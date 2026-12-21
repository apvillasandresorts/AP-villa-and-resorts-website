// Growth & Strategy: partners, finder (OpenStreetMap), contact checker, one-by-one proposals, ads, keyword volumes (docs/founder-os/FoGrowth.gs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

async function ready(http) { const env = makeEnv({ http }); env.fo.foSetup(); return { env, token: await env.login() }; }
const P = { org: 'Example Travels', kind: 'travel_agency', city: 'Indore', website: 'https://example-travels.in', email: 'hello@example-travels.in', source_url: 'https://example-travels.in/contact' };

test('partners: contact details need a source; duplicates refused; import skips duplicates', async () => {
  const { env, token } = await ready();
  let r = env.api({ action: 'f.growth.partner.save', token, record: Object.assign({}, P, { source_url: '' }) });
  assert.equal(r.ok, false); assert.match(r.error, /page where these contact details are published/);
  r = env.api({ action: 'f.growth.partner.save', token, record: P }); assert.equal(r.ok, true); assert.equal(r.record.stage, 'prospect');
  r = env.api({ action: 'f.growth.partner.save', token, record: P }); assert.equal(r.ok, false); assert.match(r.error, /already on the list/);
  r = env.api({ action: 'f.growth.partner.import', token, rows: [P, { org: 'Second Org', city: 'Ujjain', kind: 'government' }] });
  assert.deepEqual([r.result.added, r.result.skipped], [1, 1]);
  const d = env.api({ action: 'f.growth.data', token }).growth;
  assert.equal(d.partners.length, 2); assert.equal(d.meta_connected, false); assert.equal(d.sends_today, 0);
});

test('proposal: one recipient per click, must confirm the address, opt-out added, stage moves, do-not-contact refused', async () => {
  const { env, token } = await ready();
  const id = env.api({ action: 'f.growth.partner.save', token, record: P }).record.partner_id;
  let r = env.api({ action: 'f.growth.proposal.send', token, partner_id: id, subject: 'Stay partnership', body: 'Hello', confirm_to: 'other@x.com' });
  assert.equal(r.ok, false); assert.match(r.error, /Confirm the recipient/);
  const before = env.mails.length;
  r = env.api({ action: 'f.growth.proposal.send', token, partner_id: id, subject: 'Stay partnership', body: 'Hello', confirm_to: 'hello@example-travels.in' });
  assert.equal(r.ok, true); assert.equal(env.mails.length, before + 1);
  const m = env.mails[env.mails.length - 1];
  assert.equal(m.to, 'hello@example-travels.in'); assert.match(m.body, /reply "no"/); assert.equal(m.replyTo, 'apvillasandresorts@gmail.com');
  const d = env.api({ action: 'f.growth.data', token }).growth;
  assert.equal(d.partners[0].stage, 'contacted'); assert.equal(d.sends_today, 1); assert.equal(d.messages.length, 1);
  env.api({ action: 'f.growth.partner.save', token, record: Object.assign({}, d.partners[0], { stage: 'do_not_contact' }) });
  r = env.api({ action: 'f.growth.proposal.send', token, partner_id: id, subject: 'x', body: 'y', confirm_to: 'hello@example-travels.in' });
  assert.equal(r.ok, false); assert.match(r.error, /do not contact/);
});

test('finder: OpenStreetMap rows keep only real tags and link each record', async () => {
  const osm = { elements: [{ type: 'node', id: 11, tags: { name: 'Shree Tours', phone: '+91 98260 00000', website: 'shreetours.in', 'addr:city': 'Indore' } }, { type: 'way', id: 12, tags: { name: 'No Contact Travels' } }, { type: 'node', id: 13, tags: {} }] };
  const { env, token } = await ready(r => /overpass/.test(r.url) ? { code: 200, body: JSON.stringify(osm) } : { code: 404, body: '' });
  const f = env.api({ action: 'f.growth.partner.find', token, city: 'Indore', kind: 'travel' }).found;
  assert.equal(f.rows.length, 2);
  assert.equal(f.rows[0].org, 'Shree Tours'); assert.equal(f.rows[0].website, 'https://shreetours.in'); assert.equal(f.rows[0].email, '', 'no email invented');
  assert.equal(f.rows[0].source_url, 'https://www.openstreetmap.org/node/11');
});

test('contact checker: only what the organisation prints, with the page it is on', async () => {
  const site = { 'https://example-travels.in': '<a href="/contact-us">Contact us</a><a href="https://other.com/contact">x</a><img src="logo@2x.png">',
    'https://example-travels.in/contact-us': '<p>Write to sales&#64;example-travels.in or bookings [at] example-travels [dot] in, call +91 98260 12345 or 0731-2522200</p><p>you@example.com</p>' };
  const { env, token } = await ready(r => site[r.url] ? { code: 200, body: site[r.url] } : { code: 404, body: '' });
  const c = env.api({ action: 'f.growth.partner.check', token, website: 'https://example-travels.in' }).check;
  assert.deepEqual(c.pages, ['https://example-travels.in', 'https://example-travels.in/contact-us'], 'same-site contact link only');
  assert.deepEqual(c.emails.map(e => e.email).sort(), ['bookings@example-travels.in', 'sales@example-travels.in']);
  assert.ok(c.emails.every(e => e.same_domain && e.page === 'https://example-travels.in/contact-us'));
  assert.equal(c.phones.length, 2);
});

test('ads: honest Meta state; Google Ads import replaces the same day+campaign; keyword volumes replace the list', async () => {
  const { env, token } = await ready();
  let a = env.api({ action: 'f.growth.ads', token, from: '2026-12-01', to: '2026-12-31' }).ads;
  assert.equal(a.meta.connected, false); assert.match(a.meta.reason, /FO_META_TOKEN/);
  const rows = [{ date: '2026-12-10', campaign: 'Mahakal stay', spend: '1,200', impressions: 3000, clicks: 90, conversions: 4 }];
  env.api({ action: 'f.growth.ads.import', token, platform: 'google_ads', rows });
  env.api({ action: 'f.growth.ads.import', token, platform: 'google_ads', rows: [Object.assign({}, rows[0], { spend: 1500 })] });
  a = env.api({ action: 'f.growth.ads', token, from: '2026-12-01', to: '2026-12-31' }).ads;
  assert.equal(a.imported.length, 1); assert.equal(Number(a.imported[0].spend), 1500);
  env.api({ action: 'f.growth.kw.import', token, rows: [{ keyword: 'Hotels near Mahakal', avg_monthly_searches: 5000 }, { keyword: 'ujjain stay', avg_monthly_searches: 900 }] });
  const r = env.api({ action: 'f.growth.kw.import', token, rows: [{ keyword: 'villa in ujjain', avg_monthly_searches: 70 }] });
  assert.equal(r.result.imported, 1);
  const d = env.api({ action: 'f.growth.data', token }).growth;
  assert.deepEqual(d.kw_volumes.map(k => k.keyword), ['villa in ujjain']);
});

test('viewer cannot send proposals', async () => {
  const { env, token } = await ready();
  env.setUserRole('viewer');
  const r = env.api({ action: 'f.growth.proposal.send', token, partner_id: 'x' });
  assert.equal(r.ok, false); assert.match(r.error, /role/);
});

test('business facts for proposals come from the public repo file, cached', async () => {
  let calls = 0;
  const { env, token } = await ready(r => { if (/raw\.githubusercontent\.com\/.*business-facts\.json$/.test(r.url)) { calls++; return { code: 200, body: JSON.stringify({ business: { name: 'AP Villas & Resorts' } }) }; } return { code: 404, body: '' }; });
  assert.equal(env.api({ action: 'f.growth.facts', token }).facts.business.name, 'AP Villas & Resorts');
  env.api({ action: 'f.growth.facts', token }); assert.equal(calls, 1);
});

// ---- round 2: contact people engine, record book, follow-up engine, reply detector ----
async function withPartner(opts) {
  const env = makeEnv(opts || {}); env.fo.foSetup(); const token = await env.login();
  const id = env.api({ action: 'f.growth.partner.save', token, record: P }).record.partner_id;
  return { env, token, id };
}

test('people finder: names with the role printed beside them, from same-site team pages, each with its page', async () => {
  const site = { 'https://example-travels.in': '<a href="/our-team">Our team</a><a href="/contact">Contact</a><a href="https://other.com/team">x</a>',
    'https://example-travels.in/our-team': '<h3>Mr. Rakesh Sharma</h3><p>Managing Director</p><p>Priya Verma – Head of Sales</p><p>rakesh@example-travels.in</p><p>Contact Us – Office Manager</p>',
    'https://example-travels.in/contact': '<p>Call +91 98260 11111</p>' };
  const { env, token } = await ready(r => site[r.url] ? { code: 200, body: site[r.url] } : { code: 404, body: '' });
  const p = env.api({ action: 'f.growth.people', token, website: 'example-travels.in' }).people;
  assert.equal(p.pages[1], 'https://example-travels.in/our-team', 'team page read before contact page');
  assert.ok(!p.pages.some(u => /other\.com/.test(u)), 'other sites are not read');
  const names = p.people.map(x => x.name);
  assert.ok(names.includes('Mr. Rakesh Sharma')); assert.ok(names.includes('Priya Verma'));
  assert.ok(!names.some(n => /Contact/.test(n)), 'menu words are not people');
  const pv = p.people.find(x => x.name === 'Priya Verma');
  assert.equal(pv.role, 'Head of Sales'); assert.equal(pv.page, 'https://example-travels.in/our-team');
  assert.equal(p.people.find(x => x.name === 'Mr. Rakesh Sharma').role, 'Managing Director');
});

test('contacts: a person needs the page they are listed on; main contact becomes the partner POC', async () => {
  const { env, token, id } = await withPartner();
  let r = env.api({ action: 'f.growth.contact.save', token, record: { partner_id: id, name: 'Priya Verma', role: 'Head of Sales' } });
  assert.equal(r.ok, false); assert.match(r.error, /page where this person is listed/);
  r = env.api({ action: 'f.growth.contact.save', token, record: { partner_id: id, name: 'Priya Verma', role: 'Head of Sales', email: 'priya@example-travels.in', source_url: 'https://example-travels.in/our-team', is_main: 'yes' } });
  assert.equal(r.ok, true);
  const d = env.api({ action: 'f.growth.data', token }).growth;
  assert.equal(d.contacts.length, 1);
  assert.equal(d.partners[0].poc_name, 'Priya Verma'); assert.equal(d.partners[0].email, 'priya@example-travels.in');
  r = env.api({ action: 'f.growth.contact.save', token, record: { partner_id: 'nope', name: 'X Y', source_url: 'https://a.in' } });
  assert.equal(r.ok, false); assert.match(r.error, /Partner not found/);
});

test('record book: a reply or meeting moves the stage, next step is kept on the partner', async () => {
  const { env, token, id } = await withPartner();
  let r = env.api({ action: 'f.growth.log', token, record: { partner_id: id, kind: 'call', summary: '' } });
  assert.equal(r.ok, false);
  r = env.api({ action: 'f.growth.log', token, record: { partner_id: id, kind: 'email_in', summary: 'They asked for group rates', next_step: 'Send group rates', next_date: '2026-10-20' } });
  assert.equal(r.stage, 'replied');
  r = env.api({ action: 'f.growth.log', token, record: { partner_id: id, kind: 'meeting', summary: 'Met at their office' } });
  assert.equal(r.stage, 'meeting');
  const d = env.api({ action: 'f.growth.data', token }).growth;
  assert.equal(d.log.length, 2); assert.equal(d.partners[0].next_step, 'Send group rates'); assert.equal(d.partners[0].next_date, '2026-10-20');
});

test('follow-up engine: first proposal due now, follow-ups at +5 and +12 days, stops after a reply', async () => {
  const w = await withPartner(), { env, id } = w; let token = w.token;
  let q = env.api({ action: 'f.growth.data', token }).growth.queue;
  assert.equal(q.length, 1); assert.equal(q[0].kind, 'first');
  env.api({ action: 'f.growth.proposal.send', token, partner_id: id, subject: 'Stay partnership', body: 'Hello', confirm_to: P.email });
  assert.equal(env.api({ action: 'f.growth.data', token }).growth.queue.length, 0, 'nothing due the day after sending');
  env.clock.advance(5 * 86400000); token = await env.login();   // sessions end after 24 h
  q = env.api({ action: 'f.growth.data', token }).growth.queue;
  assert.equal(q.length, 1); assert.equal(q[0].kind, 'follow_up'); assert.equal(q[0].n, 1);
  env.api({ action: 'f.growth.proposal.send', token, partner_id: id, subject: 'Following up', body: 'Hello again', confirm_to: P.email, follow_up: 1 });
  env.clock.advance(12 * 86400000); token = await env.login();
  q = env.api({ action: 'f.growth.data', token }).growth.queue;
  assert.equal(q.length, 1); assert.equal(q[0].n, 2);
  env.api({ action: 'f.growth.log', token, record: { partner_id: id, kind: 'email_in', summary: 'Interested' } });
  assert.equal(env.api({ action: 'f.growth.data', token }).growth.queue.length, 0, 'a reply stops the follow-ups');
});

test('reply detector: logs a Gmail reply once (read-only Gmail API); without the scope it says how to approve', async () => {
  const queries = [];
  const http = r => {
    if (/gmail\.googleapis\.com\/gmail\/v1\/users\/me\/messages\?/.test(r.url)) { queries.push(decodeURIComponent(r.url)); return { code: 200, body: JSON.stringify({ messages: [{ id: 'm1' }] }) }; }
    if (/messages\/m1\?format=metadata/.test(r.url)) return { code: 200, body: JSON.stringify({ id: 'm1', internalDate: String(Date.parse('2026-10-17T05:00:00Z')), payload: { headers: [{ name: 'Subject', value: 'Re: Stay partnership' }] } }) };
    return { code: 404, body: '' };
  };
  const { env, token, id } = await withPartner({ http });
  env.api({ action: 'f.growth.proposal.send', token, partner_id: id, subject: 'Stay partnership', body: 'Hello', confirm_to: P.email });
  let r = env.api({ action: 'f.growth.replies', token });
  assert.equal(r.result.replies, 1); assert.match(queries[0], /from:\(example-travels\.in\)/);
  env.api({ action: 'f.growth.replies', token });
  const d = env.api({ action: 'f.growth.data', token }).growth;
  assert.equal(d.log.filter(l => l.kind === 'email_in').length, 1, 'same reply not logged twice');
  assert.equal(d.partners[0].stage, 'replied');

  const denied = await withPartner({ http: r2 => /gmail\.googleapis/.test(r2.url) ? { code: 403, body: '{"error":{"message":"Request had insufficient authentication scopes."}}' } : { code: 404, body: '' } });
  denied.env.api({ action: 'f.growth.proposal.send', token: denied.token, partner_id: denied.id, subject: 's', body: 'b', confirm_to: P.email });
  r = denied.env.api({ action: 'f.growth.replies', token: denied.token });
  assert.equal(r.ok, false); assert.match(r.error, /gmail\.readonly/); assert.match(r.error, /foGrowthAuthorize/);
});
