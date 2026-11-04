// Market intelligence, pricing settings and the automation key (docs/founder-os/FoMarket.gs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

async function ready() { const env = makeEnv({ checkins: [{ 'Submitted at': '2026-10-01T10:00:00', Reference: 'ECI-1', 'Booked through': 'Booking.com', 'Booking ID': 'BC1', Villa: 'Divinestay', 'Check-in': '2026-10-20', 'Check-out': '2026-10-22', 'Main guest': 'Asha Rao', Mobile: '9876543210', Email: 'asha@example.com', 'Total ₹': 11000 }] }); env.fo.foSetup(); return { env, token: await env.login() }; }

test('automation key: founder-only, shown once, stored only as a digest, rotatable and revocable', async () => {
  const { env, token } = await ready();
  const k = env.api({ action: 'f.automation.create', token });
  assert.match(k.key, /^apv_/);
  assert.ok(![...env.props.values()].some(v => v.includes(k.key)), 'raw key never stored');
  assert.equal(env.api({ action: 'f.m.ping', key: k.key }).pong, true);
  assert.equal(env.api({ action: 'f.data', token }).automation.active, true);
  const k2 = env.api({ action: 'f.automation.create', token });
  assert.equal(env.api({ action: 'f.m.ping', key: k.key }).auth, false, 'rotation kills the old key');
  assert.equal(env.api({ action: 'f.m.ping', key: k2.key }).ok, true);
  env.api({ action: 'f.automation.revoke', token });
  assert.equal(env.api({ action: 'f.m.ping', key: k2.key }).auth, false);
  env.setUserRole('manager');
  assert.match(env.api({ action: 'f.automation.create', token }).error, /role/);
});

test('automation key: only machine actions; never founder actions; summary has no guest data', async () => {
  const { env, token } = await ready();
  const { key } = env.api({ action: 'f.automation.create', token });
  assert.match(env.api({ action: 'f.data', key }).error, /not allowed/);
  assert.match(env.api({ action: 'f.booking.save', key, booking: {} }).error, /not allowed/);
  assert.match(env.api({ action: 'f.automation.create', key }).error, /not allowed/);
  const s = JSON.stringify(env.api({ action: 'f.m.summary', key }));
  assert.ok(!/Asha|9876543210|asha@example|BC1|ECI-1/.test(s), 'aggregates only');
  assert.match(s, /last_90/); assert.match(s, /pricing_next_30/);
  assert.equal(env.api({ action: 'f.m.ping', key: 'apv_' + 'x'.repeat(60) }).auth, false);
});

test('market import: idempotent, validated, competitors merged by name, dated observations kept', async () => {
  const { env, token } = await ready();
  const { key } = env.api({ action: 'f.automation.create', token });
  const payload = { competitors: [{ name: 'Hotel Example Ujjain', type: 'hotel', website: 'https://example.com', positioning: 'Near Mahakal' }, { name: '' }],
    rates: [{ competitor: 'Hotel Example Ujjain', observed_at: '2026-10-15', stay_date: '2026-11-08', nights: 2, price_total: 9000, bedrooms: 1, source_type: 'website', source_url: 'https://example.com/rates' }, { competitor: 'Bad', price_per_night: 0 }],
    signals: [{ date: '2026-10-15', source: 'trends', metric: 'search_growth', keyword: 'mahakal', growth_pct: 30 }] };
  const a = env.api({ action: 'f.m.market.import', key, ...payload }).result;
  assert.deepEqual([a.competitors, a.rates, a.signals, a.rejected], [1, 1, 1, 2]);
  assert.equal(env.tab('MarketRates')[0].price_per_night, '4500', 'per night from total ÷ nights');
  const b = env.api({ action: 'f.m.market.import', key, ...payload }).result;
  assert.deepEqual([b.rates, b.signals, b.skipped], [0, 0, 2], 'same observations skipped');
  assert.equal(env.tab('Competitors').length, 1, 'merged by name');
  assert.ok(env.tab('Audit').some(x => x.actor === 'automation' && x.action === 'f.m.market.import'));
  const d = env.api({ action: 'f.data', token });
  assert.equal(d.market_rates.length, 1); assert.equal(d.demand_signals.length, 1);
});

test('market records from the portal; javascript: links refused', async () => {
  const { env, token } = await ready();
  const r = env.api({ action: 'f.market.save', token, kind: 'competitor', record: { name: 'Villa X', website: 'javascript:alert(1)' } });
  assert.equal(r.ok, true); assert.equal(env.tab('Competitors')[0].website, '');
  assert.match(env.api({ action: 'f.market.save', token, kind: 'rate', record: { competitor: 'Villa X' } }).error, /price/);
  const o = env.api({ action: 'f.market.save', token, kind: 'rate', record: { competitor: 'Villa X', price_per_night: 7000, bedrooms: 3, source_type: 'ota' } });
  assert.equal(env.api({ action: 'f.market.delete', token, kind: 'rate', id: o.record.obs_id }).ok, true);
});

test('pricing settings: validated and stored; the engine reads them', async () => {
  const { env, token } = await ready();
  const r = env.api({ action: 'f.pricing.settings', token, pricing: { market_weight: 0.5, weekend_uplift: 5, villas: { divinestay: { base: 6000, floor: 5000, ceiling: 9000 }, nowhere: { base: 1 }, 'ap-suite': { floor: 9000, ceiling: 5000 } } } });
  assert.equal(r.pricing.market_weight, 0.5); assert.equal(r.pricing.weekend_uplift, 1, 'capped');
  assert.deepEqual(Object.keys(r.pricing.villas), ['divinestay'], 'unknown villa and floor>ceiling dropped');
  assert.equal(env.api({ action: 'f.data', token }).settings.pricing, JSON.stringify(r.pricing));
});

test('market report upload: sanitised, archived, idempotent per month', async () => {
  const { env, token } = await ready();
  const { key } = env.api({ action: 'f.automation.create', token });
  const html = '<html><body><h1>Market</h1><script>alert(1)</script><img src=x onerror="alert(1)">' + 'x'.repeat(300) + '</body></html>';
  const a = env.api({ action: 'f.m.report.upload', key, type: 'market', period_key: '2026-10', html });
  assert.equal(a.status, 'ok');
  const g = env.api({ action: 'f.report.get', token, report_id: a.report_id });
  assert.doesNotMatch(g.html, /<script|onerror/);
  assert.equal(env.api({ action: 'f.m.report.upload', key, type: 'market', period_key: '2026-10', html }).status, 'exists');
  assert.match(env.api({ action: 'f.m.report.upload', key, type: 'daily', html }).error, /market/);
});

test('Ujjain keyword report: automation key only, one day replaces itself, bundled for the SEO tab, setting for Keyword Planner volume', async () => {
  const { makeEnv } = await import('./gas-mock.mjs');
  const env = makeEnv(); env.fo.foSetup(); const token = await env.login();
  const { key } = env.api({ action: 'f.automation.create', token });
  const body = { action: 'f.m.searchkw.import', key, date: '2026-10-16', fetched_at: '2026-10-16T01:00:00Z', anchor: 'ujjain hotel',
    keywords: [{ keyword: 'Ujjain Hotel', kinds: 'top 24h, top 7d', latest: 92, latest_date: '2026-10-15', avg7: 88, avg30: 100, change: -12, series: [100, 95, 88] }, { keyword: 'nivasam villa ujjain', kinds: 'rising 7d', rising: 'Breakout', series: [] }],
    suggestions: [{ seed: 'ujjain hotel', phrase: 'ujjain hotel near mahakal temple for family' }], wiki: [{ lang: 'en', article: 'Ujjain', series: [{ date: '2026-10-15', value: 394 }] }] };
  const r = env.api(body); assert.equal(r.ok, true, r.error); assert.deepEqual(r.result, { keywords: 2, extra: 2 });
  env.api(body); assert.equal(env.tab('SearchKeywords').length, 2, 'same day replaced, not doubled');
  assert.equal(env.tab('SearchKeywords')[0].keyword, 'ujjain hotel');
  assert.match(env.api(Object.assign({}, body, { key: undefined, token })).error || '', /Unknown action|role/);
  const d = env.api({ action: 'f.data', token: await env.login() });
  assert.equal(d.search_keywords.length, 2); assert.equal(d.search_extra.length, 2);
  env.api({ action: 'f.settings.save', token, settings: { seo_anchor_volume: '2400' } });
  assert.equal(env.api({ action: 'f.data', token: await env.login() }).settings.seo_anchor_volume, '2400');
});

test('nightly copy to AP Apeiron: off without a key; only allowlisted fields leave; once a day; a mismatch or failure emails and never breaks the hour', async () => {
  const calls = []; let reply = { code: 200, body: JSON.stringify({ matched: true, mismatches: 0, db: { bookings: 1 } }) };
  const env = makeEnv({ http: r => { calls.push(r); return reply; } }); env.fo.foSetup(); const token = await env.login();
  env.api({ action: 'f.booking.save', token, booking: { property_id: 'ap-suite', guest_name: 'Asha Secret', guest_phone: '9876543210', guest_email: 'asha@example.com', channel: 'Direct', checkin: '2026-11-10', checkout: '2026-11-12', gross_amount: 10000, status: 'confirmed', notes: 'allergic to nuts' } });
  assert.equal(env.fo.foCloudSyncIfDue_(), 'off'); assert.equal(calls.length, 0);
  env.props.set('FO_CLOUD_URL', 'https://x.supabase.co'); env.props.set('FO_CLOUD_KEY', 'test-key'); env.props.set('FO_CLOUD_ORG', 'ap-villasandresorts'); env.props.set('FO_CLOUD_CITY', 'Ujjain');
  const hour = () => new Date(env.clock.now() + 330 * 60000).getUTCHours(); while (hour() !== 2) env.clock.advance(3600000);
  assert.equal(env.fo.foCloudSyncIfDue_(), 'not due');
  env.clock.advance(3600000); assert.match(env.fo.foCloudSyncIfDue_(), /^matched/);
  const body = calls[0].payload; assert.doesNotMatch(body, /Asha|9876543210|example\.com|allergic|guest_name|guest_id/);
  const sent = JSON.parse(body).payload; assert.equal(sent.bookings.length, env.tab('Bookings').length); assert.equal(sent.totals.gross, 10000);
  assert.ok(sent.bookings.every(b => Object.keys(b).length === 17)); assert.match(calls[1].url, /check_months/); assert.deepEqual(Object.values(JSON.parse(calls[1].payload).source)[0], { bookings: 1, nights: 2, gross: 10000, retained: Object.values(JSON.parse(calls[1].payload).source)[0].retained }); assert.doesNotMatch(calls[1].payload, /Asha|9876543210/); assert.match(calls[3].url, /refresh_learning/);
  assert.match(calls[2].url, /check_metrics/); assert.deepEqual(Object.entries(JSON.parse(calls[2].payload).source), [['ap-suite|2026-11', { occupied: 2, revenue: 10000, units: 1, available: 30, adr: 5000, occupancy: 0.0667 }]]);
  assert.equal(env.fo.foCloudSyncIfDue_(), 'not due', 'once a day'); assert.equal(calls[0].headers.apikey, 'test-key');
  env.clock.advance(864e5); reply = { code: 200, body: JSON.stringify({ matched: false, db: {} }) }; assert.match(env.fo.foCloudSyncIfDue_(), /MISMATCH/); assert.ok(env.mails.some(m => /nightly copy/.test(m.subject)));
  env.clock.advance(864e5); reply = { code: 500, body: 'boom' }; assert.match(env.fo.foCloudSyncIfDue_(), /500/);
});

test('paste box: founder only, checks the key, never returns or logs it; Run now works any time; removing it stops the copy', async () => {
  const calls = []; const env = makeEnv({ http: r => { calls.push(r); return { code: 200, body: JSON.stringify({ matched: true, mismatches: 0, db: {} }) }; } }); env.fo.foSetup(); const token = await env.login();
  const KEY = 'sb_secret_' + 'a'.repeat(30);
  assert.match(env.api({ action: 'f.cloud.save', token, key: 'sb_publishable_x' }).error, /publishable key/);
  assert.match(env.api({ action: 'f.cloud.save', token, key: '' }).error, /Paste the key/);
  assert.match(env.api({ action: 'f.cloud.save', token, key: 'sb_secret_97x•••••••' }).error, /hidden version/);
  const r0 = env.api({ action: 'f.cloud.save', token, key: 'sb_secret_aaaaa\n' + 'a'.repeat(25) + '  ' }); assert.equal(r0.ok, true, r0.error); assert.equal(env.props.get('FO_CLOUD_KEY'), KEY, 'stray line breaks are removed');
  const r = env.api({ action: 'f.cloud.save', token, key: KEY }); assert.equal(r.ok, true, r.error); assert.doesNotMatch(JSON.stringify(r), /sb_secret_/);
  assert.equal(env.props.get('FO_CLOUD_KEY'), KEY); assert.equal(env.props.get('FO_CLOUD_ORG'), 'ap-villasandresorts');
  const d = env.api({ action: 'f.data', token: await env.login() }); assert.equal(d.channel_manager.cloud.set, true); assert.doesNotMatch(JSON.stringify(d), /sb_secret_/); assert.doesNotMatch(JSON.stringify(env.tab('Audit')), /sb_secret_/);
  const run = env.api({ action: 'f.cloud.run', token: await env.login() }); assert.equal(run.ok, true, run.error); assert.match(run.detail, /matched/); assert.equal(calls[0].headers.apikey, KEY);
  assert.equal(env.api({ action: 'f.data', token: await env.login() }).channel_manager.cloud.last.status, 'ok');
  env.setUserRole('manager'); assert.match(env.api({ action: 'f.cloud.save', token: await env.login(), key: KEY }).error, /role/); env.setUserRole('founder');
  env.api({ action: 'f.cloud.clear', token: await env.login() }); assert.equal(env.fo.foCloudSyncIfDue_(), 'off');
});

test('portal to AP Apeiron: founders only; the hotel and account come from the server, never the browser; the token is never stored; failures say so', async () => {
  const calls = []; let replies = {};
  const env = makeEnv({ http: r => { calls.push(r); return /sso_owner_email/.test(r.url) ? (replies.owner || { code: 200, body: JSON.stringify('owner@hotel.test') }) : (replies.link || { code: 200, body: JSON.stringify({ hashed_token: 'abcdef0123456789abcdef0123', action_link: 'https://x/verify?token=long' }) }); } });
  env.fo.foSetup(); const token = await env.login(); const sso = b => env.api(Object.assign({ action: 'f.cloud.sso', token }, b));
  assert.match(sso().error, /not connected/); assert.equal(calls.length, 0);
  env.props.set('FO_CLOUD_URL', 'https://x.supabase.co'); env.props.set('FO_CLOUD_KEY', 'test-key'); env.props.set('FO_CLOUD_ORG', 'ap-villasandresorts');
  const r = sso({ org_slug: 'other-hotel', email: 'attacker@example.com', org: 'other-hotel' });
  assert.equal(r.ok, true, r.error); assert.equal(r.url, 'https://ap-apeiron.pages.dev/t/ap-villasandresorts'); assert.equal(r.token, 'abcdef0123456789abcdef0123'); assert.equal(r.action_link, undefined);
  assert.equal(JSON.parse(calls[0].payload).org_slug, 'ap-villasandresorts'); assert.deepEqual(JSON.parse(calls[1].payload), { type: 'magiclink', email: 'owner@hotel.test' }, 'the browser chose nothing');
  assert.match(calls[1].url, /\/auth\/v1\/admin\/generate_link$/);
  ['AuditLog', 'Audit', 'Jobs'].forEach(t => { try { assert.doesNotMatch(JSON.stringify(env.tab(t)), /abcdef0123456789/, t); } catch (e) { if (e.code === 'ERR_ASSERTION') throw e; } });
  replies = { owner: { code: 200, body: 'null' } }; assert.match(sso().error, /no owner/);
  replies = { link: { code: 500, body: 'boom' } }; assert.match(sso().error, /did not answer/);
  replies = { link: { code: 200, body: JSON.stringify({ hashed_token: 'short' }) } }; assert.match(sso().error, /did not answer/);
  replies = {}; const n = calls.length; env.setUserRole('manager'); assert.match(sso().error, /role/); env.setUserRole('viewer'); assert.match(sso().error, /role/); assert.equal(calls.length, n, 'nothing is asked for a non-founder');
});

test('cancel dates for the pace model: the first History entry that cancelled a booking, else its last update; only cancelled bookings', async () => {
  const env = makeEnv(); env.fo.foSetup(); const token = await env.login();
  const b = env.api({ action: 'f.booking.save', token, booking: { property_id: 'ap-suite', guest_name: 'A Guest', checkin: '2026-12-10', checkout: '2026-12-12', status: 'confirmed', gross_amount: 9000, channel: 'Direct' } }).booking;
  assert.deepEqual(env.fo.foCloudCancelDates_(), [], 'nothing while confirmed');
  env.clock.advance(60e3); const r = env.api({ action: "f.booking.save", token, booking: Object.assign({}, b, { status: "cancelled" }) });
  assert.equal(r.ok, true, r.error); const hist = env.tab('History').filter(h => h.booking_id === b.booking_id && /cancelled/.test(h.detail));
  const out = env.fo.foCloudCancelDates_(); assert.equal(out.length, 1); assert.equal(out[0].booking_id, b.booking_id); assert.equal(out[0].cancelled_at, String(hist[0].ts));
  assert.doesNotMatch(JSON.stringify(out), /A Guest/);
});
