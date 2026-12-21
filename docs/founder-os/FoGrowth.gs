/**
 * AP Villas Founder OS · backend part: Growth & Strategy (front end: founder/growth.js).
 * - B2B partners: travel agencies, tour operators, tourism/government bodies, corporates and institutions.
 *   Finder engine = OpenStreetMap (Overpass API, free, every row links to its OSM record).
 *   Contact checker = reads the organisation's OWN website (home + contact/about pages) and returns only the emails and
 *   phone numbers printed there, each with the page it was found on. Nothing is guessed or built (no "info@" invented).
 * - Proposals: the founder writes/edits each one in the portal and sends it himself, ONE recipient per click
 *   (MailApp from the AP Villas account, reply-to the business Gmail), max FO_GROWTH.SENDS_PER_DAY a day, never to a
 *   partner marked "do not contact", always with a one-line opt-out. No bulk send, no automatic send, no scheduled send.
 * - Ad campaigns: Meta (Facebook/Instagram) Ads insights read live when the owner sets FO_META_TOKEN + FO_META_AD_ACCOUNT
 *   in Script Properties (read-only "ads_read" token). Google Ads: campaign report CSV import (the Google Ads API needs an
 *   approved developer token). Nothing here creates, edits, starts or pays for an ad.
 * - Keyword volumes: Google Ads Keyword Planner CSV import (real Google numbers, labelled with the import date).
 * Install: add this file as "FoGrowth" in the Apps Script project, then Deploy → Manage deployments → edit → New version.
 */
const FO_GROWTH = {
  KINDS: ['travel_agency', 'tour_operator', 'tourism_body', 'government', 'corporate', 'institution', 'association', 'event_planner', 'other'],
  STAGES: ['prospect', 'to_contact', 'contacted', 'replied', 'meeting', 'partner', 'not_a_fit', 'do_not_contact'],
  SENDS_PER_DAY: 20,
  OVERPASS: 'https://overpass-api.de/api/interpreter',
  META_API: 'https://graph.facebook.com/v21.0/',
  // OSM tags per kind of partner the finder can look for
  FIND: {
    travel: ['nwr["shop"="travel_agency"]', 'nwr["office"="travel_agent"]', 'nwr["office"="tour_operator"]', 'nwr["tourism"="travel_agency"]'],
    tourism: ['nwr["tourism"="information"]["information"="office"]', 'nwr["office"="government"]["name"~"[Tt]ouris"]', 'nwr["office"="government"]["government"="tourism"]'],
    corporate: ['nwr["office"="company"]["name"]', 'nwr["man_made"="works"]["name"]', 'nwr["industrial"]["name"]'],
    institution: ['nwr["amenity"="university"]', 'nwr["amenity"="college"]["name"]'],
    events: ['nwr["amenity"="events_venue"]', 'nwr["craft"="event_planner"]', 'nwr["office"="event_management"]'],
  },
};
const FO_GROWTH_KIND_OF = { travel: 'travel_agency', tourism: 'tourism_body', corporate: 'corporate', institution: 'institution', events: 'event_planner' };

function foGrowthRoutes_() {
  return {
    'f.growth.data': [foGrowthData_, 'viewer'],
    'f.growth.facts': [foGrowthFacts_, 'viewer'],
    'f.growth.partner.save': [foGrowthPartnerSave_, 'manager'],
    'f.growth.partner.import': [foGrowthPartnerImport_, 'manager'],
    'f.growth.partner.delete': [(b, u) => foDelete_('Partners', 'partner_id', b.id, u), 'founder'],
    'f.growth.partner.find': [foGrowthFind_, 'manager'],
    'f.growth.partner.check': [foGrowthCheck_, 'manager'],
    'f.growth.proposal.send': [foGrowthSend_, 'founder'],
    'f.growth.proposal.logged': [foGrowthLogged_, 'manager'],
    'f.growth.ads': [foGrowthAds_, 'viewer'],
    'f.growth.ads.import': [foGrowthAdsImport_, 'manager'],
    'f.growth.kw.import': [foGrowthKwImport_, 'manager'],
    'f.growth.offer.save': [foGrowthOfferSave_, 'founder'],
  };
}

// ---------------------------------------------------------------- business facts (proposals and ad text are written only from these) ----------------
const FO_GROWTH_FACTS_URL = 'https://raw.githubusercontent.com/apvillasandresorts/AP-villa-and-resorts-website/main/content/business-facts.json';
function foGrowthFacts_() {
  const hit = foCacheGet_('FO_GROWTH_FACTS'); if (hit) return { facts: hit };
  let r; try { r = UrlFetchApp.fetch(FO_GROWTH_FACTS_URL, { muteHttpExceptions: true }); } catch (e) { return { ok: false, error: 'Could not read the business facts from GitHub.' }; }
  if (r.getResponseCode() !== 200) return { ok: false, error: 'Could not read the business facts from GitHub (HTTP ' + r.getResponseCode() + ').' };
  let f; try { f = JSON.parse(r.getContentText()); } catch (e) { return { ok: false, error: 'The business facts file is not valid JSON.' }; }
  foCachePut_('FO_GROWTH_FACTS', f, 3600);
  return { facts: f };
}

// ---------------------------------------------------------------- bundle ----------------
function foGrowthData_() {
  const strip = r => { delete r._row; return r; }, since = FoMetrics.addDays(foToday_(), -400), p = PropertiesService.getScriptProperties();
  let offer = {}; try { offer = JSON.parse(foSettings_().growth_offer || '{}') || {}; } catch (e) {}
  return { growth: {
    partners: foRows_('Partners').map(strip),
    ad_stats: foRows_('AdStats').filter(r => String(r.date) >= since).map(strip),
    kw_volumes: foRows_('KeywordVolumes').map(strip),
    offer, sends_today: foGrowthSendsToday_(), sends_per_day: FO_GROWTH.SENDS_PER_DAY,
    meta_connected: !!(p.getProperty('FO_META_TOKEN') && p.getProperty('FO_META_AD_ACCOUNT')),
    messages: foRows_('CrmMessages').filter(m => m.contact_type === 'partner').slice(-300).map(strip),
  } };
}
function foGrowthSendsToday_() { const t = foToday_(); return foRows_('CrmMessages').filter(m => m.contact_type === 'partner' && m.channel === 'email' && m.status === 'sent' && String(m.at).slice(0, 10) === t).length; }

// ---------------------------------------------------------------- partners ----------------
const foGrowthEmailOk_ = e => /^[^\s@<>()"',;]+@[^\s@<>()"',;]+\.[a-z]{2,}$/i.test(e);
const foGrowthUrl_ = u => { u = String(u || '').trim(); if (!u) return ''; if (!/^https?:\/\//i.test(u)) u = 'https://' + u; return /^https?:\/\/[a-z0-9.-]+\.[a-z]{2,}(?::\d+)?(\/[^\s]*)?$/i.test(u) && !foGrowthPrivateHost_(u) ? u.slice(0, 300) : ''; };
function foGrowthHost_(u) { const m = String(u || '').match(/^https?:\/\/([^/:?#]+)/i); return m ? m[1].toLowerCase().replace(/^www\./, '') : ''; }
function foGrowthPrivateHost_(u) { const h = foGrowthHost_(u); return !h || /^(localhost|.*\.local|.*\.internal)$/.test(h) || /^\d+\.\d+\.\d+\.\d+$/.test(h); }
function foGrowthClean_(x) {
  const pick = (v, list, d) => list.indexOf(v) >= 0 ? v : d;
  return { partner_id: x.partner_id || '', org: foClean_(x.org, 140).trim(), kind: pick(x.kind, FO_GROWTH.KINDS, 'other'), city: foClean_(x.city, 80).trim(),
    website: foGrowthUrl_(x.website), email: foClean_(x.email, 120).trim().toLowerCase(), phone: foClean_(x.phone, 40).replace(/[^\d+\- ()]/g, '').trim(),
    poc_name: foClean_(x.poc_name, 80).trim(), poc_role: foClean_(x.poc_role, 80).trim(), source_url: foGrowthUrl_(x.source_url), verified_at: foDate_(x.verified_at) || '',
    why: foClean_(x.why, 300).trim(), stage: pick(x.stage, FO_GROWTH.STAGES, 'prospect'), next_step: foClean_(x.next_step, 200).trim(), next_date: foDate_(x.next_date) || '',
    notes: foClean_(x.notes, 1000), last_contact: x.last_contact || '', origin: pick(x.origin, ['manual', 'research', 'openstreetmap', 'website check'], 'manual') };
}
function foGrowthValidate_(x) {
  if (!x.org) return 'Give the organisation name.';
  if (x.email && !foGrowthEmailOk_(x.email)) return 'That email address does not look right.';
  if ((x.email || x.phone || x.poc_name) && !x.source_url) return 'Add the page where these contact details are published (source), so they can be checked.';
  if (!x.partner_id && foRows_('Partners').some(p => p.org.toLowerCase() === x.org.toLowerCase() && (p.city || '').toLowerCase() === (x.city || '').toLowerCase())) return 'That organisation is already on the list.';
  return null;
}
function foGrowthPartnerSave_(b, user) {
  const x = foGrowthClean_(b.record || {});
  if (x.partner_id) { const old = foRows_('Partners').find(p => p.partner_id === x.partner_id); if (old && old.last_contact && !x.last_contact) x.last_contact = old.last_contact; }
  return foUpsert_('Partners', 'partner_id', 'PTN', x, user, foGrowthValidate_);
}
/** Adds several checked rows at once (the researched starter list, or rows picked from the finder). Skips duplicates. */
function foGrowthPartnerImport_(b, user) {
  const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 100); let added = 0, skipped = 0; const errors = [];
  rows.forEach(r => { const out = foGrowthPartnerSave_({ record: Object.assign({}, r, { partner_id: '' }) }, user); if (out.ok === false) { skipped++; if (errors.length < 5) errors.push((r.org || '?') + ': ' + out.error); } else added++; });
  return { result: { added, skipped, errors } };
}

/** Finder engine: organisations of a kind in a city from OpenStreetMap. Returns candidates; nothing is saved until the founder adds them. */
function foGrowthFind_(b) {
  const city = foClean_(b.city, 60).replace(/["\\\]\[]/g, '').trim(), kind = FO_GROWTH.FIND[b.kind] ? b.kind : 'travel';
  if (!city) return { ok: false, error: 'Type a city, e.g. Indore.' };
  const cacheKey = 'FO_GF_' + kind + '_' + city.toLowerCase().replace(/\W/g, ''), hit = foCacheGet_(cacheKey); if (hit) return { found: hit };
  const q = '[out:json][timeout:25];area["name"="' + city + '"]["boundary"="administrative"]->.a;(' + FO_GROWTH.FIND[kind].map(s => s + '(area.a);').join('') + ');out center tags 120;';
  let res; try { res = UrlFetchApp.fetch(FO_GROWTH.OVERPASS, { method: 'post', payload: { data: q }, muteHttpExceptions: true, headers: { 'User-Agent': 'FounderOS-growth/1.0' } }); }
  catch (e) { return { ok: false, error: 'OpenStreetMap did not answer: ' + String(e.message || e).slice(0, 120) }; }
  if (res.getResponseCode() !== 200) return { ok: false, error: 'OpenStreetMap is busy (HTTP ' + res.getResponseCode() + '). Try again in a minute.' };
  let j; try { j = JSON.parse(res.getContentText()); } catch (e) { return { ok: false, error: 'OpenStreetMap sent an unreadable answer.' }; }
  const have = {}; foRows_('Partners').forEach(p => { have[p.org.toLowerCase()] = p.partner_id; });
  const found = foGrowthOsmRows_(j.elements || [], city, FO_GROWTH_KIND_OF[kind]).map(r => Object.assign(r, { already: have[r.org.toLowerCase()] || '' }));
  const out = { city, kind, rows: found, fetched_at: foNow_(), source: 'OpenStreetMap contributors (ODbL), via the Overpass API' };
  foCachePut_(cacheKey, out, 21600);
  return { found: out };
}
/** Pure: OSM elements → partner candidates (also used by tests). Only tags the element really has; each row links to its OSM record. */
function foGrowthOsmRows_(elements, city, kind) {
  const seen = {}, out = [];
  elements.forEach(e => {
    const t = e.tags || {}, name = String(t.name || t['name:en'] || '').trim(); if (!name || seen[name.toLowerCase()]) return; seen[name.toLowerCase()] = 1;
    const email = String(t.email || t['contact:email'] || '').split(/[;,]/)[0].trim().toLowerCase();
    out.push({ org: name, kind, city: t['addr:city'] || city, website: foGrowthUrl_(t.website || t['contact:website'] || t.url || ''),
      email: foGrowthEmailOk_(email) ? email : '', phone: String(t.phone || t['contact:phone'] || t['contact:mobile'] || '').split(/[;,]/)[0].trim(),
      address: [t['addr:housenumber'], t['addr:street'], t['addr:suburb'], t['addr:city']].filter(Boolean).join(', '),
      source_url: 'https://www.openstreetmap.org/' + (e.type || 'node') + '/' + e.id, origin: 'openstreetmap' });
  });
  return out.sort((a, b) => (b.website ? 2 : 0) + (b.email ? 1 : 0) - (a.website ? 2 : 0) - (a.email ? 1 : 0));
}

/** Contact checker: reads the organisation's own site and returns only what is printed there, with the page it was found on. */
function foGrowthCheck_(b) {
  const site = foGrowthUrl_(b.website); if (!site) return { ok: false, error: 'This organisation has no website to check. Add one first.' };
  if (foCounter_('FO_GROWTH_CHECKS', 3600) > 60) return { ok: false, error: 'Too many website checks this hour. Please wait a little.' };
  const host = foGrowthHost_(site), get = url => { try { const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': 'Mozilla/5.0 (FounderOS contact check)' } }); return r.getResponseCode() === 200 ? String(r.getContentText()).slice(0, 600000) : ''; } catch (e) { return ''; } };
  const home = get(site); if (!home) return { ok: false, error: 'The website did not open (' + host + '). Check the address.' };
  const pages = [[site, home]];
  foGrowthContactLinks_(home, site).slice(0, 3).forEach(u => { const h = get(u); if (h) pages.push([u, h]); });
  const found = foGrowthExtract_(pages, host);
  return { check: { website: site, host, pages: pages.map(p => p[0]), emails: found.emails, phones: found.phones, checked_at: foNow_() } };
}
/** Pure: links on the same site whose address or text says contact / about / reach us. */
function foGrowthContactLinks_(html, base) {
  const host = foGrowthHost_(base), origin = (String(base).match(/^https?:\/\/[^/]+/i) || [''])[0], out = [];
  String(html).replace(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]{0,200}?)<\/a>/gi, (m, href, text) => {
    if (!/contact|about|reach|enquir|inquir|office|connect|support/i.test(href + ' ' + text.replace(/<[^>]+>/g, ''))) return m;
    let u = href.trim(); if (/^(mailto|tel|javascript):/i.test(u)) return m;
    if (/^\/\//.test(u)) u = 'https:' + u; else if (/^\//.test(u)) u = origin + u; else if (!/^https?:/i.test(u)) u = origin + '/' + u.replace(/^\.\//, '');
    if (foGrowthHost_(u) === host && out.indexOf(u) < 0) out.push(u);
    return m;
  });
  return out;
}
/** Pure: emails and Indian phone numbers printed on the pages, each with the first page it appears on. */
function foGrowthExtract_(pages, host) {
  const emails = {}, phones = {}, bad = /\.(png|jpe?g|gif|webp|svg|css|js)$|^(example|test|user|name|email|your)@|@(example|sentry|wixpress|domain)\./i;
  pages.forEach(([url, html]) => {
    const text = String(html).replace(/&#64;|&#x40;/gi, '@').replace(/\s*\[\s*at\s*\]\s*/gi, '@').replace(/\s*\[\s*dot\s*\]\s*/gi, '.');
    (text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []).forEach(e => {
      e = e.toLowerCase().replace(/\.$/, ''); if (bad.test(e) || !foGrowthEmailOk_(e)) return;
      if (!emails[e]) emails[e] = { email: e, page: url, same_domain: e.split('@')[1].replace(/^www\./, '') === host || host.endsWith('.' + e.split('@')[1]) || e.split('@')[1].endsWith(host) };
    });
    const plain = text.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
    (plain.match(/(?:\+91[\s-]?|\b0)?[6-9]\d{4}[\s-]?\d{5}\b|\b0\d{2,4}[\s-]\d{6,8}\b|\b1800[\s-]?\d{3}[\s-]?\d{4}\b/g) || []).forEach(p => {
      const k = p.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').replace(/^0(?=[6-9]\d{9}$)/, ''); if (k.length < 10 || k.length > 12) return;
      if (!phones[k]) phones[k] = { phone: p.trim(), page: url };
    });
  });
  return { emails: Object.keys(emails).map(k => emails[k]).sort((a, b) => (b.same_domain ? 1 : 0) - (a.same_domain ? 1 : 0)).slice(0, 12), phones: Object.keys(phones).map(k => phones[k]).slice(0, 8) };
}

// ---------------------------------------------------------------- proposals ----------------
/** One proposal to one partner, sent by the founder's click. The address must be the one saved (with its source) on the partner. */
function foGrowthSend_(b, user) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const p = foRows_('Partners').find(x => x.partner_id === b.partner_id); if (!p) return { ok: false, error: 'Partner not found.' };
    if (p.stage === 'do_not_contact') return { ok: false, error: p.org + ' is marked "do not contact".' };
    if (!p.email || !foGrowthEmailOk_(p.email)) return { ok: false, error: 'No checked email address for ' + p.org + '. Use “Check contacts” or add one with its source.' };
    if (String(b.confirm_to || '').trim().toLowerCase() !== p.email) return { ok: false, error: 'Confirm the recipient address first.' };
    const subject = foClean_(b.subject, 160).trim(), body = foClean_(b.body, 6000).trim();
    if (!subject || !body) return { ok: false, error: 'Write a subject and a message.' };
    if (foGrowthSendsToday_() >= FO_GROWTH.SENDS_PER_DAY) return { ok: false, error: 'You have sent ' + FO_GROWTH.SENDS_PER_DAY + ' partner proposals today. The rest can go tomorrow, so each one stays personal.' };
    if (MailApp.getRemainingDailyQuota() < 1) return { ok: false, error: 'Google allows no more emails from this account today.' };
    const optout = 'If partnerships like this are not relevant to you, just reply "no" and we will not write again.';
    const full = body + (body.indexOf('reply "no"') >= 0 ? '' : '\n\n' + optout);
    let status = 'sent';
    try { MailApp.sendEmail({ to: p.email, subject, body: full, name: 'AP Villas & Resorts', replyTo: 'apvillasandresorts@gmail.com' }); } catch (e) { status = 'failed'; }
    foAppend_('CrmMessages', { msg_id: foId_('MSG'), at: foNow_(), channel: 'email', direction: 'out', contact_type: 'partner', contact_id: p.partner_id, name: p.org, to: p.email, subject, body: full.slice(0, 1500), status, template: foClean_(b.template, 60), related: 'growth', by: user.email });
    if (status === 'sent') { p.stage = ['prospect', 'to_contact'].indexOf(p.stage) >= 0 ? 'contacted' : p.stage; p.last_contact = foNow_(); p.updated_at = foNow_(); p.updated_by = user.email; foUpdate_('Partners', p._row, p); }
    foAudit_(user.email, 'growth_proposal', p.partner_id + ' ' + status, status === 'sent' ? 'ok' : 'error');
    return status === 'sent' ? { result: { sent: 1, to: p.email, sends_today: foGrowthSendsToday_() } } : { ok: false, error: 'Gmail did not send it. Nothing was sent; try again later.' };
  } finally { lock.releaseLock(); }
}
/** The founder sent the proposal from his own Gmail: record it and move the partner to "contacted". Sends nothing. */
function foGrowthLogged_(b, user) {
  const p = foRows_('Partners').find(x => x.partner_id === b.partner_id); if (!p) return { ok: false, error: 'Partner not found.' };
  foAppend_('CrmMessages', { msg_id: foId_('MSG'), at: foNow_(), channel: 'email', direction: 'out', contact_type: 'partner', contact_id: p.partner_id, name: p.org, to: p.email, subject: foClean_(b.subject, 160), body: foClean_(b.body, 1500), status: 'sent from Gmail', template: foClean_(b.template, 60), related: 'growth', by: user.email });
  p.stage = ['prospect', 'to_contact'].indexOf(p.stage) >= 0 ? 'contacted' : p.stage; p.last_contact = foNow_(); p.updated_at = foNow_(); p.updated_by = user.email; foUpdate_('Partners', p._row, p);
  return { result: { logged: 1 } };
}
function foGrowthOfferSave_(b, user) {
  const o = b.offer || {}, keep = {};
  ['agent_terms', 'corporate_terms', 'group_terms', 'signature', 'gmail_account'].forEach(k => { keep[k] = foClean_(o[k], 600).trim(); });
  foSettingSet_('growth_offer', JSON.stringify(keep)); foAudit_(user.email, 'growth_offer', 'saved', 'ok');
  return { offer: keep };
}

// ---------------------------------------------------------------- ads ----------------
/** Ad results for a period: Meta live (if the owner connected a read-only token) + imported Google Ads / other rows. */
function foGrowthAds_(b) {
  const from = foDate_(b.from), to = foDate_(b.to); if (!from || !to || to < from) return { ok: false, error: 'Check the dates.' };
  const imported = foRows_('AdStats').filter(r => String(r.date) >= from && String(r.date) <= to).map(r => { delete r._row; return r; });
  return { ads: { from, to, meta: foGrowthMeta_(from, to), imported } };
}
function foGrowthMeta_(from, to) {
  const p = PropertiesService.getScriptProperties(), token = p.getProperty('FO_META_TOKEN'), acct = String(p.getProperty('FO_META_AD_ACCOUNT') || '').replace(/^act_/, '');
  if (!token || !acct) return { connected: false, reason: 'Meta (Facebook/Instagram) Ads is not connected: add FO_META_TOKEN and FO_META_AD_ACCOUNT in Script Properties.' };
  const key = 'FO_META_' + acct + from + to, hit = foCacheGet_(key); if (hit) return hit;
  const url = FO_GROWTH.META_API + 'act_' + encodeURIComponent(acct) + '/insights?level=campaign&limit=200&time_increment=all_days&fields=' + encodeURIComponent('campaign_name,spend,impressions,clicks,reach,actions') +
    '&time_range=' + encodeURIComponent(JSON.stringify({ since: from, until: to }));
  let r; try { r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + token } }); } catch (e) { return { connected: false, reason: 'Meta did not answer.' }; }
  let j = {}; try { j = JSON.parse(r.getContentText() || '{}'); } catch (e) {}
  if (r.getResponseCode() !== 200) return { connected: false, reason: 'Meta refused: ' + String((j.error && j.error.message) || 'HTTP ' + r.getResponseCode()).slice(0, 200) };
  const leadish = /lead|onsite_conversion\.messaging|contact|submit_application|complete_registration|click_to_call/;
  const rows = (j.data || []).map(x => ({ campaign: x.campaign_name, spend: Number(x.spend) || 0, impressions: Number(x.impressions) || 0, clicks: Number(x.clicks) || 0, reach: Number(x.reach) || 0,
    conversions: (x.actions || []).filter(a => leadish.test(a.action_type)).reduce((s, a) => s + (Number(a.value) || 0), 0) }));
  const out = { connected: true, rows, fetched_at: foNow_(), source: 'Meta Marketing API (read-only)' };
  foCachePut_(key, out, 3600);
  return out;
}
/** Rows from a Google Ads (or other platform) campaign report: {platform, rows:[{date, campaign, spend, impressions, clicks, conversions, conv_value}]}. Replaces the same platform+date+campaign. */
function foGrowthAdsImport_(b, user) {
  const platform = ['google_ads', 'meta', 'other'].indexOf(b.platform) >= 0 ? b.platform : 'google_ads', rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 5000);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const clean = rows.map(r => ({ platform, date: foDate_(r.date), campaign: foClean_(r.campaign, 120).trim(), spend: foNum_(r.spend), impressions: foNum_(r.impressions), clicks: foNum_(r.clicks), conversions: foNum_(r.conversions), conv_value: foNum_(r.conv_value), source: foClean_(b.source || 'CSV import', 80), imported_at: foNow_() }))
      .filter(r => r.date && r.campaign);
    if (!clean.length) return { ok: false, error: 'No rows with a date and a campaign name were found. Download the report with the “Day” and “Campaign” columns.' };
    const keys = {}; clean.forEach(r => { keys[r.platform + '|' + r.date + '|' + r.campaign] = 1; });
    foRows_('AdStats').filter(r => keys[r.platform + '|' + r.date + '|' + r.campaign]).sort((a, c) => c._row - a._row).forEach(r => foDeleteRow_('AdStats', r._row));
    clean.forEach(r => { r.row_id = foId_('AD'); foAppend_('AdStats', r); });
    foAudit_(user.email, 'growth_ads_import', platform + ' ' + clean.length + ' rows', 'ok');
    return { result: { imported: clean.length, skipped: rows.length - clean.length } };
  } finally { lock.releaseLock(); }
}

// ---------------------------------------------------------------- keyword volumes ----------------
function foGrowthClearTab_(name) {
  const sh = foTab_(name), n = foLastRow_(name) - 1; if (n < 1) return;
  if (typeof sh.deleteRows === 'function') sh.deleteRows(2, n); else for (let i = n + 1; i >= 2; i--) sh.deleteRow(i);
  delete FO_MEMO.rows[name]; delete FO_MEMO.last[name]; foTouch_();
}
/** Keyword Planner export rows: {rows:[{keyword, avg_monthly_searches, competition, low_bid, high_bid}]}. Replaces the whole list. */
function foGrowthKwImport_(b, user) {
  const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 3000).map(r => ({ keyword: foClean_(r.keyword, 120).trim().toLowerCase(), avg_monthly_searches: foHasNum_(r.avg_monthly_searches) ? foNum_(r.avg_monthly_searches) : '',
    competition: foClean_(r.competition, 20), low_bid: foHasNum_(r.low_bid) ? foNum_(r.low_bid) : '', high_bid: foHasNum_(r.high_bid) ? foNum_(r.high_bid) : '', source: 'Google Ads Keyword Planner (CSV import)', imported_at: foNow_() })).filter(r => r.keyword);
  if (!rows.length) return { ok: false, error: 'No keywords found in the file.' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    foGrowthClearTab_('KeywordVolumes');
    rows.forEach(r => foAppend_('KeywordVolumes', r));
    foAudit_(user.email, 'growth_kw_import', rows.length + ' keywords', 'ok');
    return { result: { imported: rows.length } };
  } finally { lock.releaseLock(); }
}
