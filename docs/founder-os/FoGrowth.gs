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
  FOLLOW_UPS: [5, 12],   // days after the previous email with no reply: follow-up 1, follow-up 2; then the engine stops
  LOG_KINDS: ['call', 'whatsapp', 'meeting', 'email_in', 'email_out', 'visit', 'note'],
  ROLE_WORDS: /\b(founder|co-founder|owner|proprietor|director|managing director|md|ceo|coo|cfo|chairman|chairperson|president|vice president|vp|head|manager|general manager|gm|officer|secretary|partner|coordinator|executive|lead|principal|dean|registrar|joint director|deputy director|commissioner|collector)\b/i,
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
    'f.growth.people': [foGrowthPeople_, 'manager'],
    'f.growth.contact.save': [foGrowthContactSave_, 'manager'],
    'f.growth.contact.delete': [(b, u) => foDelete_('PartnerContacts', 'contact_id', b.id, u), 'manager'],
    'f.growth.log': [foGrowthLog_, 'manager'],
    'f.growth.log.delete': [(b, u) => foDelete_('PartnerLog', 'log_id', b.id, u), 'founder'],
    'f.growth.replies': [foGrowthReplies_, 'manager'],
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
    messages: foRows_('CrmMessages').filter(m => m.contact_type === 'partner').slice(-1000).map(strip),
    contacts: foRows_('PartnerContacts').map(strip),
    log: foRows_('PartnerLog').slice(-2000).map(strip),
    queue: foGrowthQueue_(foToday_()),
    sequence: FO_GROWTH.FOLLOW_UPS,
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
    if (status === 'sent') { p.stage = ['prospect', 'to_contact'].indexOf(p.stage) >= 0 ? 'contacted' : p.stage; p.next_step = 'Follow up if no reply'; p.next_date = FoMetrics.addDays(foToday_(), FO_GROWTH.FOLLOW_UPS[Math.min(foRows_('CrmMessages').filter(m => m.contact_type === 'partner' && m.contact_id === p.partner_id && /^sent/.test(m.status)).length, FO_GROWTH.FOLLOW_UPS.length) - 1] || 7); p.last_contact = foNow_(); p.updated_at = foNow_(); p.updated_by = user.email; foUpdate_('Partners', p._row, p); }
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


// ---------------------------------------------------------------- contact people engine ----------------
/** Reads the organisation's own team / leadership / about / contact pages and returns named people with the role printed
 * next to them, plus the emails and phones on those pages. Only what the pages print; each person keeps the page it is on. */
function foGrowthPeople_(b) {
  const site = foGrowthUrl_(b.website); if (!site) return { ok: false, error: 'This organisation has no website to read. Add one first.' };
  if (foCounter_('FO_GROWTH_CHECKS', 3600) > 60) return { ok: false, error: 'Too many website checks this hour. Please wait a little.' };
  const host = foGrowthHost_(site), get = url => { try { const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': 'Mozilla/5.0 (FounderOS contact check)' } }); return r.getResponseCode() === 200 ? String(r.getContentText()).slice(0, 600000) : ''; } catch (e) { return ''; } };
  const home = get(site); if (!home) return { ok: false, error: 'The website did not open (' + host + ').' };
  const pages = [[site, home]], seen = [site];
  foGrowthPeopleLinks_(home, site).slice(0, 5).forEach(u => { if (seen.indexOf(u) >= 0) return; seen.push(u); const h = get(u); if (h) pages.push([u, h]); });
  const people = foGrowthPeopleExtract_(pages), found = foGrowthExtract_(pages, host);
  return { people: { website: site, host, pages: pages.map(p => p[0]), people, emails: found.emails, phones: found.phones, checked_at: foNow_() } };
}
/** Pure: same-site links that usually list people (team, leadership, management, about, contact, directors, board). */
function foGrowthPeopleLinks_(html, base) {
  const host = foGrowthHost_(base), origin = (String(base).match(/^https?:\/\/[^/]+/i) || [''])[0], out = [], rank = [];
  String(html).replace(/<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]{0,200}?)<\/a>/gi, (m, href, text) => {
    const t = href + ' ' + text.replace(/<[^>]+>/g, ''), score = /team|leadership|management|our-people|directors|board|staff|faculty|officials|who-we-are|key-people/i.test(t) ? 2 : /about|contact|reach|office|connect/i.test(t) ? 1 : 0;
    if (!score) return m;
    let u = href.trim(); if (/^(mailto|tel|javascript):/i.test(u)) return m;
    if (/^\/\//.test(u)) u = 'https:' + u; else if (/^\//.test(u)) u = origin + u; else if (!/^https?:/i.test(u)) u = origin + '/' + u.replace(/^\.\//, '');
    if (foGrowthHost_(u) === host && out.indexOf(u) < 0) { out.push(u); rank.push(score); }
    return m;
  });
  return out.map((u, i) => [u, rank[i]]).sort((a, c) => c[1] - a[1]).map(x => x[0]);
}
/** Pure: "Name — Role" pairs printed on the pages. A name is 2–4 capitalised words (titles like Mr, Ms, Dr, Shri, Smt, Prof allowed),
 * on the same line as a role word or on the line right before it. Emails on the same or next line are attached. */
function foGrowthPeopleExtract_(pages) {
  const out = [], key = {}, honor = '(?:(?:Mr|Mrs|Ms|Dr|Shri|Smt|Sh|Prof|Er|CA|Capt|Col)\\.?\\s+)?';
  const nameRe = new RegExp('^' + honor + '([A-Z][a-zA-Z\\.\'-]+(?:\\s+[A-Z][a-zA-Z\\.\'-]+){1,3})$');
  const bad = /^(about|contact|our|the|home|team|meet|read|view|click|call|email|address|office|board|message|welcome|copyright|privacy|terms|book|tour|package|best|top|india|madhya|pradesh|ujjain|indore|bhopal|new|delhi|mumbai)\b/i;
  pages.forEach(([url, html]) => {
    const lines = String(html).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/td|\/tr|\/span|\/a|\/strong|\/b)\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&')
      .split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    lines.forEach((line, i) => {
      if (line.length > 140 || !FO_GROWTH.ROLE_WORDS.test(line)) return;
      let name = '', role = '';
      const parts = line.split(/\s*[,|–—:\-]\s*|\s+\(\s*/);   // "Name, Role" / "Name – Role" / "Name (Role)"
      if (parts.length >= 2 && nameRe.test(parts[0].trim()) && FO_GROWTH.ROLE_WORDS.test(parts.slice(1).join(' '))) { name = parts[0].trim(); role = parts.slice(1).join(', ').replace(/\)\s*$/, '').trim(); }
      else if (i > 0 && nameRe.test(lines[i - 1]) && line.length <= 80) { name = lines[i - 1]; role = line; }
      if (!name || bad.test(name.replace(new RegExp('^' + honor), '')) || role.length > 90) return;
      const near = [lines[i], lines[i + 1] || ''].join(' '), em = (near.replace(/\s*\[\s*at\s*\]\s*/gi, '@').replace(/\s*\[\s*dot\s*\]\s*/gi, '.').match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/) || [''])[0].toLowerCase();
      const k = name.toLowerCase(); if (key[k]) return; key[k] = 1;
      out.push({ name, role, email: foGrowthEmailOk_(em) ? em : '', page: url });
    });
  });
  return out.slice(0, 25);
}
function foGrowthContactSave_(b, user) {
  const x = b.record || {}, rec = { contact_id: x.contact_id || '', partner_id: foClean_(x.partner_id, 40), name: foClean_(x.name, 80).trim(), role: foClean_(x.role, 90).trim(),
    email: foClean_(x.email, 120).trim().toLowerCase(), phone: foClean_(x.phone, 40).replace(/[^\d+\- ()]/g, '').trim(), source_url: foGrowthUrl_(x.source_url), found_at: foDate_(x.found_at) || foToday_(), is_main: x.is_main === 'yes' ? 'yes' : '' };
  const out = foUpsert_('PartnerContacts', 'contact_id', 'PC', rec, user, r => !r.partner_id || !foRows_('Partners').some(p => p.partner_id === r.partner_id) ? 'Partner not found.' : !r.name ? 'Give the person\'s name.' : r.email && !foGrowthEmailOk_(r.email) ? 'That email address does not look right.' : !r.source_url ? 'Add the page where this person is listed, so it can be checked.' : null);
  if (out.ok !== false && rec.is_main === 'yes') {   // main contact: becomes the partner's POC (and its email, when the person has one)
    foRows_('PartnerContacts').filter(c => c.partner_id === rec.partner_id && c.contact_id !== out.record.contact_id && c.is_main === 'yes').forEach(c => { c.is_main = ''; foUpdate_('PartnerContacts', c._row, c); });
    const p = foRows_('Partners').find(x2 => x2.partner_id === rec.partner_id);
    if (p) { p.poc_name = rec.name; p.poc_role = rec.role; if (rec.email) { p.email = rec.email; p.source_url = rec.source_url; } if (rec.phone && !p.phone) p.phone = rec.phone; p.verified_at = rec.found_at; p.updated_at = foNow_(); p.updated_by = user.email; foUpdate_('Partners', p._row, p); }
  }
  return out;
}

// ---------------------------------------------------------------- record book ----------------
/** One line in the partner's history: a call, WhatsApp, meeting, visit, email in/out or note. A reply moves the stage to "replied". */
function foGrowthLog_(b, user) {
  const x = b.record || {}, p = foRows_('Partners').find(r => r.partner_id === x.partner_id); if (!p) return { ok: false, error: 'Partner not found.' };
  const kind = FO_GROWTH.LOG_KINDS.indexOf(x.kind) >= 0 ? x.kind : 'note', summary = foClean_(x.summary, 1500).trim();
  if (!summary) return { ok: false, error: 'Write what happened.' };
  const rec = { log_id: foId_('PL'), partner_id: p.partner_id, at: x.at ? String(x.at).slice(0, 19) : foNow_(), kind, summary, outcome: foClean_(x.outcome, 200), next_step: foClean_(x.next_step, 200), next_date: foDate_(x.next_date) || '', by: user.email };
  foAppend_('PartnerLog', rec);
  if (kind === 'email_in' && ['prospect', 'to_contact', 'contacted'].indexOf(p.stage) >= 0) p.stage = 'replied';
  if (kind === 'meeting' && ['prospect', 'to_contact', 'contacted', 'replied'].indexOf(p.stage) >= 0) p.stage = 'meeting';
  if (FO_GROWTH.STAGES.indexOf(x.stage) >= 0) p.stage = x.stage;   // the founder chose a stage on the form
  if (rec.next_step) p.next_step = rec.next_step; if (rec.next_date) p.next_date = rec.next_date;
  p.last_contact = rec.at; p.updated_at = foNow_(); p.updated_by = user.email; foUpdate_('Partners', p._row, p);
  foAudit_(user.email, 'growth_log', p.partner_id + ' ' + kind, 'ok');
  return { record: rec, stage: p.stage };
}

// ---------------------------------------------------------------- follow-up engine ----------------
/** Pure-ish: what is due today. New prospects with a checked email (first proposal) and contacted partners whose last email
 * got no reply after FO_GROWTH.FOLLOW_UPS days (follow-up 1, 2). Stops at a reply, a meeting, a partner, not-a-fit or do-not-contact. */
function foGrowthQueue_(today) {
  const msgs = foRows_('CrmMessages').filter(m => m.contact_type === 'partner' && m.direction === 'out' && /^sent/.test(m.status)), logs = foRows_('PartnerLog'), out = [];
  foRows_('Partners').forEach(p => {
    if (!p.email || ['replied', 'meeting', 'partner', 'not_a_fit', 'do_not_contact'].indexOf(p.stage) >= 0) return;
    if (logs.some(l => l.partner_id === p.partner_id && (l.kind === 'email_in' || l.kind === 'meeting'))) return;
    const sent = msgs.filter(m => m.contact_id === p.partner_id).map(m => String(m.at).slice(0, 10)).sort();
    if (!sent.length) { if (p.stage === 'to_contact' || p.stage === 'prospect') out.push({ partner_id: p.partner_id, org: p.org, email: p.email, kind: 'first', n: 0, due: today, priority: p.stage === 'to_contact' ? 1 : 2 }); return; }
    const n = sent.length; if (n > FO_GROWTH.FOLLOW_UPS.length) return;   // proposal + all follow-ups sent: the engine stops
    const due = FoMetrics.addDays(sent[n - 1], FO_GROWTH.FOLLOW_UPS[n - 1]);
    if (due <= today) out.push({ partner_id: p.partner_id, org: p.org, email: p.email, kind: 'follow_up', n, due, last_sent: sent[n - 1], priority: 0 });
  });
  return out.sort((a, c) => a.priority - c.priority || (a.due < c.due ? -1 : 1));
}
/** Reply detector: looks in the AP Villas Gmail inbox for mail from each contacted partner's address (or domain) since the
 * first email. A reply is logged in the record book and stops the follow-ups. Reads only, through the Gmail API with the
 * read-only scope gmail.readonly (never full Gmail access). Setup: add that scope to appsscript.json, run foGrowthAuthorize. */
const FO_GMAIL_API = 'https://gmail.googleapis.com/gmail/v1/users/me/';
function foGrowthGmail_(path) {
  const r = UrlFetchApp.fetch(FO_GMAIL_API + path, { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } });
  const code = r.getResponseCode(), body = String(r.getContentText() || '');
  if (code === 401 || code === 403) throw new Error('permission: ' + body.slice(0, 120));
  if (code !== 200) throw new Error('Gmail API ' + code);
  return JSON.parse(body);
}
function foGrowthReplies_(b, user) {
  const msgs = foRows_('CrmMessages').filter(m => m.contact_type === 'partner' && m.direction === 'out' && /^sent/.test(m.status));
  const targets = foRows_('Partners').filter(p => p.email && ['contacted', 'to_contact', 'prospect'].indexOf(p.stage) >= 0 && msgs.some(m => m.contact_id === p.partner_id)).slice(0, 40);
  if (!targets.length) return { result: { checked: 0, replies: 0, found: [] } };
  const found = [];
  try {
    targets.forEach(p => {
      const first = msgs.filter(m => m.contact_id === p.partner_id).map(m => String(m.at).slice(0, 10)).sort()[0], dom = p.email.split('@')[1];
      const free = /^(gmail|yahoo|hotmail|outlook|rediffmail|live|icloud)\./i.test(dom);
      const q = 'in:inbox from:(' + (free ? p.email : dom) + ') after:' + first.replace(/-/g, '/');
      const list = foGrowthGmail_('messages?maxResults=1&q=' + encodeURIComponent(q));
      if (list.messages && list.messages.length) {
        const m = foGrowthGmail_('messages/' + encodeURIComponent(list.messages[0].id) + '?format=metadata&metadataHeaders=Subject');
        const subj = ((m.payload && m.payload.headers) || []).filter(h => /^subject$/i.test(h.name)).map(h => h.value)[0] || '';
        const when = Utilities.formatDate(new Date(Number(m.internalDate)), FO.TZ, "yyyy-MM-dd'T'HH:mm:ss");
        if (!foRows_('PartnerLog').some(l => l.partner_id === p.partner_id && l.kind === 'email_in' && l.at === when))
          foGrowthLog_({ record: { partner_id: p.partner_id, kind: 'email_in', at: when, summary: 'Reply received: ' + foClean_(subj, 150) } }, user);
        found.push({ partner_id: p.partner_id, org: p.org, at: when });
      }
    });
  } catch (e) {
    const msg = String(e && e.message || e);
    return { ok: false, error: /permission|authoriz|scope|insufficient/i.test(msg) ? 'Reply check needs read-only Gmail access: add "https://www.googleapis.com/auth/gmail.readonly" to oauthScopes in appsscript.json, run foGrowthAuthorize once and approve, then deploy a new version.' : 'Gmail check failed: ' + msg.slice(0, 120) };
  }
  return { result: { checked: targets.length, replies: found.length, found } };
}
/** Run once from the Apps Script editor (after adding the gmail.readonly scope to appsscript.json) to approve read-only Gmail access. */
function foGrowthAuthorize() { const p = foGrowthGmail_('profile'); Logger.log('Read-only Gmail access works for ' + p.emailAddress + '.'); }
