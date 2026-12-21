/**
 * AP Villas Founder OS · Growth & Strategy (back end: docs/founder-os/FoGrowth.gs).
 * Scorecard from the booking ledger, B2B partners (finder + contact checker + one-by-one proposals),
 * ad campaign tracker (Meta live, Google Ads report import) + campaign starter (paste-ready kits, never spends),
 * search keywords (top 200 Google queries from Search Console, Keyword Planner volumes) and a growth plan.
 * Every figure shows where it came from; nothing is invented, nothing is sent or spent without the founder's own click.
 */
(function () {
  'use strict';
  var U = window.FoUI, M = U.M, S = U.S, I = window.FoInsights;
  var esc = U.esc, $ = U.$, $$ = U.$$, inr = U.inr, dmy = U.dmy, dm = U.dm, when = U.when, toast = U.toast;
  function today() { return U.today(); }
  function n0(v) { return Math.round(Number(v) || 0).toLocaleString('en-IN'); }
  function pc(v, d) { return v == null || !isFinite(v) ? '—' : (Math.round(v * Math.pow(10, 2 + (d == null ? 1 : d))) / Math.pow(10, d == null ? 1 : d)) + '%'; }
  function kpi(label, value, cmp) { return '<div class="fo-card"><div class="fo-kpi__label">' + esc(label) + '</div><div class="fo-kpi__value">' + value + '</div><div class="fo-kpi__cmp">' + (cmp || '') + '</div></div>'; }
  function card(title, sub, body, tools) { return '<div class="fo-card"><h3>' + esc(title) + (sub ? ' <small>' + esc(sub) + '</small>' : '') + (tools ? '<span class="fo-card__tools">' + tools + '</span>' : '') + '</h3>' + body + '</div>'; }
  function table(head, rows, empty, numCols) {
    if (!rows.length) return '<div class="fo-empty">' + esc(empty || 'Nothing yet.') + '</div>';
    numCols = numCols || [];
    return '<div class="fo-tablewrap"><table class="fo-table"><thead><tr>' + head.map(function (h, i) { return '<th' + (numCols.indexOf(i) >= 0 ? ' class="num"' : '') + '>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td' + (numCols.indexOf(i) >= 0 ? ' class="num"' : '') + '>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function loading(msg) { return '<div class="fo-loading"><div class="fo-spin"></div><div>' + esc(msg) + '</div></div>'; }
  function canEdit() { return S.user && (S.user.role === 'founder' || S.user.role === 'manager'); }
  function isFounder() { return S.user && S.user.role === 'founder'; }
  function badge(text, kind) { return '<span class="fo-badge' + (kind ? ' fo-badge--' + kind : '') + '">' + esc(text) + '</span>'; }
  function src(text) { return '<span class="fo-hint">Source: ' + esc(text) + '</span>'; }
  function ext(url, label) { return url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label || url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48)) + '</a>' : '<span class="fo-hint">—</span>'; }
  function pastRange() { var r = U.currentRange(), to = r.to > today() ? today() : r.to; return { from: r.from > to ? to : r.from, to: to }; }

  // ------------------------------------------------------------ data ------------------------------------------------------------
  // the growth bundle comes from its own server action, so the main data load stays as it is
  function getGrowth(force) {
    if (!force && S.growth) return Promise.resolve(S.growth);
    return U.api('f.growth.data', {}).then(function (j) {
      if (!j.ok) { S.growthErr = j.error; S.growth = null; throw new Error(j.error); }
      S.growthErr = ''; S.growth = j.growth; return j.growth;
    });
  }
  function serverMissing(msg) { return /unknown action/i.test(String(msg || '')); }
  function setupCard(msg) {
    if (!serverMissing(msg)) return '<div class="fo-empty">' + esc(msg) + '</div>';
    return '<div class="fo-card"><h3>One server update is needed for this section</h3><p>The portal part is live; the server part waits for you to paste it into Apps Script (about two minutes, once).</p><ol class="fo-hint" style="line-height:1.8">' +
      '<li>Open the Apps Script project <b>“AP Villas E-Check-in”</b>.</li><li>Replace the file <b>FoCore</b> with <code>docs/founder-os/FoCore.gs</code> from GitHub (it adds 3 sheet tabs and the new routes).</li>' +
      '<li>Add a new script file named <b>FoGrowth</b> with <code>docs/founder-os/FoGrowth.gs</code>.</li><li>Deploy → Manage deployments → edit → <b>New version</b> → Deploy (same URL).</li>' +
      '<li>Reload this page. Optional: add <code>FO_META_TOKEN</code> and <code>FO_META_AD_ACCOUNT</code> in Script Properties for live Meta ads results.</li></ol></div>';
  }
  var FACTS = null;
  // content/ is not deployed, so the server reads business-facts.json from the public GitHub repo (main); local previews read the file itself
  function getFacts() {
    if (FACTS) return Promise.resolve(FACTS);
    return fetch('/content/business-facts.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('no local file'); return r.json(); })
      .catch(function () { return U.api('f.growth.facts', {}).then(function (j) { if (!j.ok) throw new Error(j.error); return j.facts; }); })
      .then(function (f) { FACTS = f; return f; });
  }

  // ------------------------------------------------------------ view ------------------------------------------------------------
  function viewGrowth(page) {
    var T = U.tabs('growth', [['overview', 'Scorecard'], ['partners', 'B2B partners'], ['ads', 'Ad campaigns'], ['starter', 'Campaign starter'], ['keywords', 'Search keywords'], ['plan', 'Growth plan']]);
    page.innerHTML = U.hello('Growth & strategy', 'Where bookings come from, who to partner with, what ads and searches bring, and what to do next. Real data only; nothing is sent, published or paid for unless you click it yourself.') + T.html + '<div id="gr"></div>';
    U.wireTabs(page, 'growth');
    ({ overview: overview, partners: partners, ads: ads, starter: starter, keywords: keywords, plan: plan }[T.cur] || overview)($('#gr'));
  }

  // ------------------------------------------------------------ scorecard ------------------------------------------------------------
  function ledger(r) {
    return (S.data.bookings || []).filter(function (b) { if (b.status === 'void' || b.status === 'cancelled') return false; var d = M.dateOf(b.created_at); return d && d >= r.from && d <= r.to; });
  }
  function overview(body) {
    var r = U.currentRange(), list = ledger(r), ch = S.data.channels || [];
    var direct = list.filter(function (b) { return M.isDirect(b.channel, ch); }), net = list.reduce(function (s, b) { return s + M.netAmount(b); }, 0);
    var com = 0, unknown = 0; list.forEach(function (b) { var c = M.commissionOf(b, ch); com += c.amount; if (c.basis === 'unknown') unknown++; });
    var byCh = {}, bySrc = {}, guests = {};
    list.forEach(function (b) {
      var k = b.channel || 'Unknown', c = M.commissionOf(b, ch), x = byCh[k] || (byCh[k] = { n: 0, net: 0, com: 0, unk: 0 }); x.n++; x.net += M.netAmount(b); x.com += c.amount; if (c.basis === 'unknown') x.unk++;
      var s = String(b.acquisition_source || '').trim() || '(not recorded)'; bySrc[s] = (bySrc[s] || 0) + 1;
    });
    (S.data.bookings || []).forEach(function (b) { if (b.status !== 'void' && b.guest_id) guests[b.guest_id] = (guests[b.guest_id] || 0) + 1; });
    var repeat = Object.keys(guests).filter(function (g) { return guests[g] > 1; }).length, gcount = Object.keys(guests).length;
    body.innerHTML = '<div class="fo-grid fo-grid--kpi">' + kpi('Bookings made', String(list.length), esc(dmy(r.from)) + ' – ' + esc(dmy(r.to))) + kpi('Direct share', list.length ? pc(direct.length / list.length, 0) : '—', 'of bookings (WhatsApp, phone, website, walk-in)') +
      kpi('Net booking value', inr(net)) + kpi('Commission to OTAs', inr(com), unknown ? '<span class="down">' + unknown + ' with unknown rate</span>' : 'recorded or from your rates') +
      kpi('Repeat guests', gcount ? String(repeat) : '—', gcount ? pc(repeat / gcount, 0) + ' of all guests, all time' : '') + '</div>' +
      '<div class="fo-grid fo-grid--2" style="margin-top:14px">' + card('Bookings by channel', 'your ledger', table(['Channel', 'Bookings', 'Net value', 'Commission'], Object.keys(byCh).sort(function (a, b) { return byCh[b].net - byCh[a].net; }).map(function (k) { var x = byCh[k]; return [esc(k) + (M.isDirect(k, ch) ? ' ' + badge('direct') : ''), x.n, inr(x.net), x.unk ? '<span class="fo-hint">' + inr(x.com) + ' + ' + x.unk + ' unknown</span>' : inr(x.com)]; }), 'No bookings made in this period.', [1, 2, 3]) +
        '<p class="fo-hint">Every booking moved from an OTA to WhatsApp keeps that commission. Commission rates are the ones you set in Settings; blank rates show as unknown, never guessed.</p>') +
      card('How guests found you', '“Found us via” on each booking', table(['Answer', 'Bookings'], Object.keys(bySrc).sort(function (a, b) { return bySrc[b] - bySrc[a]; }).map(function (k) { return [esc(k), bySrc[k]]; }), 'Nothing recorded yet.', [1]) +
        '<p class="fo-hint">The e-check-in form asks every guest this. It is the only place where Google, Instagram, agents and friends can be told apart for WhatsApp bookings.</p>') + '</div>' +
      '<div id="gr-eng" style="margin-top:14px">' + loading('Checking the growth engines…') + '</div>';
    getGrowth().then(function (g) {
      var st = {}; g.partners.forEach(function (p) { st[p.stage] = (st[p.stage] || 0) + 1; });
      var due = g.partners.filter(function (p) { return p.next_date && p.next_date <= today() && ['partner', 'not_a_fit', 'do_not_contact'].indexOf(p.stage) < 0; });
      $('#gr-eng').innerHTML = '<div class="fo-grid fo-grid--2">' + card('B2B pipeline', g.partners.length + ' organisations', table(['Stage', 'Count'], STAGES.filter(function (s) { return st[s[0]]; }).map(function (s) { return [esc(s[1]), st[s[0]]]; }), 'No partners yet. Open B2B partners to add the researched starter list.', [1]) +
          (due.length ? '<p><b>' + due.length + ' follow-up' + (due.length > 1 ? 's' : '') + ' due:</b> ' + due.slice(0, 5).map(function (p) { return esc(p.org); }).join(', ') + '</p>' : '') + '<p><a href="#/growth/partners">Open B2B partners →</a></p>') +
        card('Engines', 'what feeds this tab', table(['Engine', 'State'], [
          ['Booking ledger (scorecard)', badge('live')], ['Search Console (search keywords)', '<a href="#/growth/keywords">check</a>'],
          ['Meta ads (live read)', g.meta_connected ? badge('connected') : badge('not connected', 'muted')], ['Google Ads (report import)', g.ad_stats.filter(function (a) { return a.platform === 'google_ads'; }).length ? badge('rows imported') : badge('no import yet', 'muted')],
          ['Keyword Planner volumes', g.kw_volumes.length ? badge(g.kw_volumes.length + ' keywords') : badge('no import yet', 'muted')], ['Partner finder (OpenStreetMap)', badge('ready')], ['Proposals sent today', g.sends_today + ' of ' + g.sends_per_day]], '')) + '</div>';
    }).catch(function (e) { var b = $('#gr-eng'); if (b) b.innerHTML = setupCard(e.message); });
  }

  // ------------------------------------------------------------ B2B partners ------------------------------------------------------------
  var KINDS = [['travel_agency', 'Travel agency'], ['tour_operator', 'Tour operator'], ['tourism_body', 'Tourism body'], ['government', 'Government office'], ['corporate', 'Corporate'], ['institution', 'University / institute'], ['association', 'Industry association'], ['event_planner', 'Event / wedding planner'], ['other', 'Other']];
  var STAGES = [['prospect', 'Prospect'], ['to_contact', 'To contact'], ['contacted', 'Contacted'], ['replied', 'Replied'], ['meeting', 'Meeting / call'], ['partner', 'Partner'], ['not_a_fit', 'Not a fit'], ['do_not_contact', 'Do not contact']];
  function label(list, v) { return (list.filter(function (x) { return x[0] === v; })[0] || [0, v])[1]; }
  function partners(body) {
    body.innerHTML = loading('Loading partners…');
    getGrowth().then(function (g) { drawPartners(body, g); }).catch(function (e) { body.innerHTML = setupCard(e.message); });
  }
  function drawPartners(body, g) {
    var ed = canEdit(), f = S.growthFilter || { kind: '', stage: '', q: '' };
    var rows = g.partners.filter(function (p) { return (!f.kind || p.kind === f.kind) && (!f.stage || p.stage === f.stage) && (!f.q || (p.org + ' ' + p.city).toLowerCase().indexOf(f.q.toLowerCase()) >= 0); })
      .sort(function (a, b) { return STAGES.map(function (s) { return s[0]; }).indexOf(a.stage) - STAGES.map(function (s) { return s[0]; }).indexOf(b.stage) || (a.org < b.org ? -1 : 1); });
    body.innerHTML = '<div class="fo-note" style="margin-bottom:14px"><b>How this works:</b> find organisations (OpenStreetMap finder or the researched starter list), check their contacts on their <i>own</i> website, then write one proposal at a time. ' +
      'Each proposal goes to one address you confirm, from your AP Villas account, with an easy opt-out; at most ' + g.sends_per_day + ' a day (' + g.sends_today + ' sent today). Contact details always keep the page they came from.</div>' +
      (ed ? '<div class="fo-toolbar"><button class="btn btn--primary" id="pt-find">Find partners</button><button class="btn" id="pt-seed">Add researched starter list</button><button class="btn" id="pt-add">+ Add one</button>' + (isFounder() ? '<button class="btn" id="pt-offer">Proposal settings</button>' : '') + '</div>' : '') +
      '<div class="fo-toolbar">' + U.sel('pt-k', [['', 'All kinds']].concat(KINDS), f.kind) + U.sel('pt-s', [['', 'All stages']].concat(STAGES), f.stage) + '<input class="fo-input" id="pt-q" placeholder="Search name or city" value="' + esc(f.q) + '"><span class="fo-hint">' + rows.length + ' of ' + g.partners.length + '</span><button class="btn btn--sm" id="pt-csv">CSV</button></div>' +
      '<div class="fo-card">' + table(['Organisation', 'Kind', 'Contact (from their own pages)', 'Stage', 'Next', ''], rows.map(function (p) {
        return ['<b>' + esc(p.org) + '</b><br><small class="fo-hint">' + esc(p.city || '') + (p.website ? ' · ' + ext(p.website) : '') + '</small>' + (p.why ? '<br><small>' + esc(p.why) + '</small>' : ''),
          esc(label(KINDS, p.kind)),
          (p.email ? esc(p.email) : '<span class="fo-hint">no email yet</span>') + (p.phone ? '<br><small>' + esc(p.phone) + '</small>' : '') + (p.poc_name || p.poc_role ? '<br><small>' + esc([p.poc_name, p.poc_role].filter(Boolean).join(', ')) + '</small>' : '') + (p.source_url ? '<br><small>' + ext(p.source_url, 'source') + (p.verified_at ? ' · checked ' + esc(dm(p.verified_at)) : '') + '</small>' : ''),
          badge(label(STAGES, p.stage), p.stage === 'partner' ? '' : p.stage === 'do_not_contact' || p.stage === 'not_a_fit' ? 'muted' : p.stage === 'prospect' ? 'muted' : 'gold') + (p.last_contact ? '<br><small class="fo-hint">last ' + esc(dm(p.last_contact)) + '</small>' : ''),
          '<small>' + esc(p.next_step || '') + (p.next_date ? ' ' + esc(dm(p.next_date)) : '') + '</small>',
          ed ? '<button class="btn btn--sm" data-prop="' + esc(p.partner_id) + '"' + (p.stage === 'do_not_contact' ? ' disabled' : '') + '>Proposal</button> <button class="btn btn--sm" data-edit="' + esc(p.partner_id) + '">Edit</button>' : ''];
      }), g.partners.length ? 'Nothing matches these filters.' : 'No partners yet. Start with “Add researched starter list” (20 organisations with contacts checked on their own sites on 21 Dec 2026) or “Find partners”.') + '</div>';
    function refilter() { S.growthFilter = { kind: $('#pt-k').value, stage: $('#pt-s').value, q: $('#pt-q').value }; drawPartners(body, g); }
    $('#pt-k').onchange = refilter; $('#pt-s').onchange = refilter; $('#pt-q').onchange = refilter;
    $('#pt-csv').onclick = function () { U.csvDownload('ap-villas-partners', ['Organisation', 'Kind', 'City', 'Website', 'Email', 'Phone', 'Contact person', 'Role', 'Source', 'Checked', 'Stage', 'Next step', 'Next date', 'Last contact'], rows.map(function (p) { return [p.org, label(KINDS, p.kind), p.city, p.website, p.email, p.phone, p.poc_name, p.poc_role, p.source_url, p.verified_at, label(STAGES, p.stage), p.next_step, p.next_date, p.last_contact]; })); };
    if (!ed) return;
    $('#pt-add').onclick = function () { partnerForm(body, { kind: 'travel_agency', stage: 'prospect' }); };
    $('#pt-find').onclick = function () { finder(body); };
    $('#pt-seed').onclick = function () {
      this.disabled = true;
      fetch('growth-seed.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (seed) {
        var rows = seed.rows.map(function (x) { return Object.assign({}, x, { verified_at: seed.checked_at, origin: 'research', stage: 'prospect' }); });
        return U.api('f.growth.partner.import', { rows: rows });
      }).then(function (j) { if (!j.ok) throw new Error(j.error); toast(j.result.added + ' added, ' + j.result.skipped + ' already on the list'); return getGrowth(true); }).then(function (g2) { drawPartners(body, g2); })
        .catch(function (e) { toast(e.message, true); var b = $('#pt-seed'); if (b) b.disabled = false; });
    };
    if ($('#pt-offer')) $('#pt-offer').onclick = function () { offerForm(g); };
    $$('[data-edit]', body).forEach(function (b) { b.onclick = function () { partnerForm(body, g.partners.filter(function (p) { return p.partner_id === b.dataset.edit; })[0]); }; });
    $$('[data-prop]', body).forEach(function (b) { b.onclick = function () { proposal(body, g.partners.filter(function (p) { return p.partner_id === b.dataset.prop; })[0]); }; });
  }
  var P_FIELDS = [['org', 'Organisation', 'text'], ['kind', 'Kind', KINDS], ['city', 'City', 'text'], ['website', 'Website', 'url'], ['email', 'Email (as printed on their site)', 'email'], ['phone', 'Phone', 'text'],
    ['poc_name', 'Contact person (only if their site names one)', 'text'], ['poc_role', 'Their role', 'text'], ['source_url', 'Source page for these details', 'url'], ['verified_at', 'Checked on', 'date'],
    ['stage', 'Stage', STAGES], ['next_step', 'Next step', 'text'], ['next_date', 'Next step date', 'date'], ['why', 'Why they fit (one line)', 'text'], ['notes', 'Notes', 'area']];
  function fields(list, rec) {
    return list.map(function (f) {
      var v = rec[f[0]] == null ? '' : rec[f[0]];
      if (Array.isArray(f[2])) return '<label class="fo-field">' + esc(f[1]) + '<select name="' + f[0] + '">' + f[2].map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(v) === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>';
      if (f[2] === 'area') return '<label class="fo-field full">' + esc(f[1]) + '<textarea name="' + f[0] + '" rows="' + (f[3] || 3) + '">' + esc(v) + '</textarea></label>';
      return '<label class="fo-field">' + esc(f[1]) + '<input name="' + f[0] + '" type="' + f[2] + '" value="' + esc(v) + '"></label>';
    }).join('');
  }
  function collect(form) { var o = {}; $$('[name]', form).forEach(function (i) { o[i.name] = i.value; }); return o; }
  function head(title) { return '<div class="fo-drawer__head"><h2 class="serif" style="font-size:24px">' + esc(title) + '</h2><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>'; }
  function partnerForm(body, rec) {
    var p = U.drawer(head(rec.partner_id ? rec.org : 'New partner') + '<form class="fo-form" novalidate>' + fields(P_FIELDS, rec) +
      '<div class="full">' + (rec.website ? '<button type="button" class="btn btn--sm" id="pf-check">Check contacts on their website</button> ' : '') + '<div id="pf-found"></div><div class="fo-msg" id="pf-msg"></div><button class="btn btn--primary" type="submit">Save</button>' +
      (rec.partner_id && isFounder() ? ' <button type="button" class="btn btn--danger" id="pf-del">Delete</button>' : '') + '</div></form>');
    var form = $('form', p);
    form.onsubmit = function (e) {
      e.preventDefault(); var o = collect(form); if (rec.partner_id) o.partner_id = rec.partner_id; if (!rec.partner_id) o.origin = rec.origin || 'manual';
      U.api('f.growth.partner.save', { record: o }).then(function (j) { if (!j.ok) { $('#pf-msg', p).textContent = j.error; return; } p.parentNode.remove(); toast('Saved'); getGrowth(true).then(function (g) { drawPartners(body, g); }); });
    };
    if ($('#pf-del', p)) $('#pf-del', p).onclick = function () { if (confirm('Delete ' + rec.org + ' and its pipeline notes? Messages already logged stay in the CRM.')) U.api('f.growth.partner.delete', { id: rec.partner_id }).then(function (j) { if (!j.ok) return toast(j.error, true); p.parentNode.remove(); getGrowth(true).then(function (g) { drawPartners(body, g); }); }); };
    if ($('#pf-check', p)) $('#pf-check', p).onclick = function () { checkContacts(p, form, form.website.value); };
  }
  /** Contact checker: shows what their own site prints; one click copies a detail into the form together with its page. */
  function checkContacts(p, form, website) {
    var box = $('#pf-found', p); box.innerHTML = loading('Reading their website…');
    U.api('f.growth.partner.check', { website: website }).then(function (j) {
      if (!j.ok) { box.innerHTML = '<div class="fo-empty">' + esc(j.error) + '</div>'; return; }
      var c = j.check;
      box.innerHTML = '<div class="fo-note" style="margin:10px 0"><b>Found on ' + esc(c.host) + '</b> (' + c.pages.length + ' page' + (c.pages.length > 1 ? 's' : '') + ' read)' +
        (c.emails.length ? '<ul style="margin:6px 0;padding-left:18px">' + c.emails.map(function (e, i) { return '<li>' + esc(e.email) + (e.same_domain ? '' : ' ' + badge('other domain', 'warn')) + ' · ' + ext(e.page, 'page') + ' <button type="button" class="btn btn--sm" data-use-e="' + i + '">Use</button></li>'; }).join('') + '</ul>' : '<p class="fo-hint">No email address is printed on these pages (some sites only have a form). Call or use their form instead; nothing is guessed.</p>') +
        (c.phones.length ? '<ul style="margin:6px 0;padding-left:18px">' + c.phones.map(function (x, i) { return '<li>' + esc(x.phone) + ' · ' + ext(x.page, 'page') + ' <button type="button" class="btn btn--sm" data-use-p="' + i + '">Use</button></li>'; }).join('') + '</ul>' : '') + '</div>';
      $$('[data-use-e]', box).forEach(function (b) { b.onclick = function () { var e = c.emails[+b.dataset.useE]; form.email.value = e.email; form.source_url.value = e.page; form.verified_at.value = today(); toast('Email and its source filled in. Save to keep it.'); }; });
      $$('[data-use-p]', box).forEach(function (b) { b.onclick = function () { var x = c.phones[+b.dataset.useP]; form.phone.value = x.phone; if (!form.source_url.value) form.source_url.value = x.page; form.verified_at.value = today(); toast('Phone filled in. Save to keep it.'); }; });
    });
  }
  /** Finder: OpenStreetMap organisations of a kind in a city. Picked rows are added as prospects with their OSM link as the source. */
  function finder(body) {
    var p = U.drawer(head('Find partners') + '<p class="fo-hint">Searches OpenStreetMap (free, public map data) for organisations in a city. Only the details on the map are shown; use “Check contacts” on each one afterwards to read their own website.</p>' +
      '<div class="fo-toolbar"><input class="fo-input" id="fd-city" placeholder="City, e.g. Indore" value="' + esc(S.growthCity || 'Indore') + '">' + U.sel('fd-kind', [['travel', 'Travel agencies & tour operators'], ['tourism', 'Tourism / government offices'], ['corporate', 'Companies & factories'], ['institution', 'Universities & colleges'], ['events', 'Event venues & planners']], S.growthKind || 'travel') +
      '<button class="btn btn--primary" id="fd-go">Search</button></div><div id="fd-res"></div>');
    $('#fd-go', p).onclick = function () {
      var city = $('#fd-city', p).value.trim(), kind = $('#fd-kind', p).value, res = $('#fd-res', p); S.growthCity = city; S.growthKind = kind;
      res.innerHTML = loading('Asking OpenStreetMap…');
      U.api('f.growth.partner.find', { city: city, kind: kind }).then(function (j) {
        if (!j.ok) { res.innerHTML = '<div class="fo-empty">' + esc(j.error) + '</div>'; return; }
        var f = j.found, rows = f.rows;
        res.innerHTML = (rows.length ? '<div class="fo-toolbar"><button class="btn btn--primary" id="fd-add">Add ticked as prospects</button><span class="fo-hint">' + rows.length + ' found · ' + esc(f.source) + '</span></div>' : '') +
          table(['', 'Name', 'Website', 'On the map', 'Record'], rows.map(function (r, i) {
            return [r.already ? badge('on list', 'muted') : '<input type="checkbox" data-pick="' + i + '"' + (r.website || r.email || r.phone ? ' checked' : '') + '>', '<b>' + esc(r.org) + '</b><br><small class="fo-hint">' + esc(r.address || r.city) + '</small>', ext(r.website), esc([r.email, r.phone].filter(Boolean).join(' · ') || '—'), ext(r.source_url, 'OSM')];
          }), 'OpenStreetMap has nothing of this kind mapped in ' + city + '. Try a bigger city nearby, or another kind.');
        if ($('#fd-add', p)) $('#fd-add', p).onclick = function () {
          var picked = $$('[data-pick]', res).filter(function (c) { return c.checked; }).map(function (c) { return Object.assign({}, rows[+c.dataset.pick], { stage: 'prospect', verified_at: today() }); });
          if (!picked.length) return toast('Tick at least one.', true);
          U.api('f.growth.partner.import', { rows: picked }).then(function (j2) { if (!j2.ok) return toast(j2.error, true); toast(j2.result.added + ' added' + (j2.result.skipped ? ', ' + j2.result.skipped + ' skipped' : '')); p.parentNode.remove(); getGrowth(true).then(function (g) { drawPartners(body, g); }); });
        };
      });
    };
  }
  function offerForm(g) {
    var o = g.offer || {};
    var p = U.drawer(head('Proposal settings') + '<p class="fo-hint">Your own terms go into the proposals word for word. Leave a box empty and the proposal keeps a [[fill in]] mark that must be replaced before it can be sent. Nothing here is made up.</p><form class="fo-form" novalidate>' +
      fields([['agent_terms', 'Travel agents & tour operators: what you offer (e.g. commission or net rates, how bookings are confirmed)', 'area'], ['corporate_terms', 'Corporates & institutions: what you offer (e.g. corporate rate, billing, GST invoice)', 'area'], ['group_terms', 'Tourism bodies & groups: what you offer (e.g. group stays, yatra groups)', 'area'],
        ['signature', 'Signature (your name and title)', 'text'], ['gmail_account', 'Gmail account for “Open in Gmail” (your AP Villas Gmail)', 'email']], { agent_terms: o.agent_terms, corporate_terms: o.corporate_terms, group_terms: o.group_terms, signature: o.signature || 'Apoorv Singh, Founder, AP Villas & Resorts', gmail_account: o.gmail_account || 'apvillasandresorts@gmail.com' }) +
      '<div class="full"><div class="fo-msg" id="of-msg"></div><button class="btn btn--primary" type="submit">Save</button></div></form>');
    $('form', p).onsubmit = function (e) { e.preventDefault(); U.api('f.growth.offer.save', { offer: collect(this) }).then(function (j) { if (!j.ok) { $('#of-msg', p).textContent = j.error; return; } g.offer = j.offer; p.parentNode.remove(); toast('Saved'); }); };
  }

  // ---------- proposal writer: facts from content/business-facts.json, your terms from Proposal settings ----------
  function villaLines(f) {
    return (f.villas || []).map(function (v) { var price = Number(v.from_price_inr_per_night); return '• ' + v.name + ': sleeps up to ' + v.sleeps + (v.bedrooms ? ', ' + v.bedrooms + ' bedrooms' : '') + (price ? ', from ₹' + price.toLocaleString('en-IN') + ' a night' : ''); }).join('\n');
  }
  function included(f) { var l = (f.shared_facts && f.shared_facts.included_in_every_villa) || []; return l.slice(0, 8).join(', '); }
  function draftFor(p, f, offer) {
    var b = f.business || {}, sf = f.shared_facts || {}, gc = f.group_capacity || {}, kind = p.kind, greet = p.poc_name ? 'Dear ' + p.poc_name + ',' : 'Dear ' + p.org + ' team,';
    var intro = 'I am Apoorv, founder of ' + b.name + ' in Ujjain. We run ' + (b.villa_count || 'five') + ' owner-operated villas: ' + String(sf.distance_to_mahakaleshwar || '').replace(/\s*\(owner confirmed[^)]*\)/, '') + '.';
    var what = 'What every stay includes: ' + included(f) + '. ' + (sf.mahakal_shuttle ? sf.mahakal_shuttle + '. ' : '') + (sf.bhasma_aarti_help ? 'Our caretaker helps guests with the Bhasma Aarti booking process and the early-morning drop.' : '');
    var cap = gc.largest_single_villa_sleeps ? 'For groups, our largest villa sleeps up to ' + gc.largest_single_villa_sleeps + ' guests, and all five together sleep ' + gc.all_five_villas_combined_sleeps + '.' : '';
    var terms, subject, ask;
    if (kind === 'travel_agency' || kind === 'tour_operator') {
      subject = 'Stay partner for your Ujjain–Mahakal packages: ' + b.name;
      ask = 'I saw that you ' + (p.why ? lc(p.why) : 'arrange trips to Ujjain') + '. We would like to be a stay option for your Ujjain guests, especially families and groups who want a whole villa near the temple.';
      terms = offer.agent_terms || '[[fill in your agent terms in Proposal settings: commission or net rates, how you confirm bookings]]';
    } else if (kind === 'corporate' || kind === 'institution' || kind === 'association') {
      subject = 'Corporate stays near Mahakaleshwar, Ujjain: ' + b.name;
      ask = 'Teams, visiting faculty, trainees and guests from ' + p.org + ' who travel to Ujjain could stay with us as a private villa instead of hotel rooms, with a caretaker and breakfast included.';
      terms = offer.corporate_terms || '[[fill in your corporate terms in Proposal settings: rate, billing, GST invoice]]';
    } else {
      subject = 'Pilgrim stays near Mahakaleshwar for your visitors: ' + b.name;
      ask = 'We would be glad to be a recommended stay for pilgrims and groups visiting Ujjain' + (p.kind === 'tourism_body' ? ', and to take part in your programmes for registered stays' : '') + '.';
      terms = offer.group_terms || '[[fill in what you offer groups in Proposal settings]]';
    }
    var bodyTxt = greet + '\n\n' + intro + '\n\n' + ask + '\n\nOur villas:\n' + villaLines(f) + '\n\n' + what + (cap ? '\n\n' + cap : '') + '\n\nWhat we offer you:\n' + terms +
      '\n\nPhotos, villa details and reviews: ' + b.website + '\nWhatsApp: ' + b.whatsapp_number + '\n\nWould you be open to a short call this week?\n\nWarm regards,\n' + (offer.signature || 'Apoorv Singh, Founder, ' + b.name) + '\n' + b.name + ', Ujjain · ' + b.whatsapp_number + ' · ' + b.website;
    return { subject: subject, body: bodyTxt, template: 'growth_' + kind };
  }
  function lc(s) { s = String(s || '').trim(); return s ? s.charAt(0).toLowerCase() + s.slice(1).replace(/[.;]\s*$/, '') : s; }
  function proposal(body, p) {
    var d = U.drawer(head('Proposal to ' + p.org) + loading('Writing the draft from your business facts…'));
    Promise.all([getFacts(), getGrowth()]).then(function (a) {
      var f = a[0], g = a[1], dr = draftFor(p, f, g.offer || {}), sent = (g.messages || []).filter(function (m) { return m.contact_id === p.partner_id; });
      d.innerHTML = head('Proposal to ' + p.org) +
        (sent.length ? '<div class="fo-note" style="margin-bottom:10px"><b>Already written to them:</b> ' + sent.map(function (m) { return esc(dm(m.at)) + ' (' + esc(m.status) + ')'; }).join(', ') + '</div>' : '') +
        '<form class="fo-form" novalidate><label class="fo-field full">To<input name="to" type="email" value="' + esc(p.email || '') + '" readonly></label>' +
        '<label class="fo-field full">Subject<input name="subject" value="' + esc(dr.subject) + '"></label><label class="fo-field full">Message<textarea name="body" rows="18">' + esc(dr.body) + '</textarea></label>' +
        '<div class="full"><p class="fo-hint">Facts come from content/business-facts.json; your terms from Proposal settings. Edit freely. Sending adds one line: “If partnerships like this are not relevant to you, just reply "no" and we will not write again.” Replies go to apvillasandresorts@gmail.com.</p>' +
        (p.email ? '' : '<p class="fo-msg">No checked email yet: use “Check contacts” in Edit, or call ' + esc(p.phone || 'them') + '.</p>') +
        '<div class="fo-msg" id="pp-msg"></div>' +
        '<button type="button" class="btn" id="pp-gmail"' + (p.email ? '' : ' disabled') + '>Open in Gmail</button> ' + (isFounder() ? '<button type="button" class="btn btn--primary" id="pp-send"' + (p.email ? '' : ' disabled') + '>Send to ' + esc(p.email || '—') + '</button> ' : '') +
        '<button type="button" class="btn" id="pp-copy">Copy</button> <button type="button" class="btn btn--sm" id="pp-logged">I sent it from Gmail</button></div></form>';
      var form = $('form', d), msg = $('#pp-msg', d);
      function holes() { return /\[\[[^\]]*\]\]/.test(form.body.value + form.subject.value); }
      $('#pp-copy', d).onclick = function () { try { navigator.clipboard.writeText('Subject: ' + form.subject.value + '\n\n' + form.body.value).then(function () { toast('Copied'); }); } catch (e) {} };
      $('#pp-gmail', d).onclick = function () {
        if (holes()) { msg.textContent = 'Replace the [[fill in]] parts first.'; return; }
        var acct = (g.offer && g.offer.gmail_account) || 'apvillasandresorts@gmail.com';
        window.open('https://mail.google.com/mail/?authuser=' + encodeURIComponent(acct) + '&view=cm&fs=1&to=' + encodeURIComponent(p.email) + '&su=' + encodeURIComponent(form.subject.value) + '&body=' + encodeURIComponent(form.body.value), '_blank', 'noopener');
        msg.textContent = 'Gmail opened with this draft. Press Send there, then tap “I sent it from Gmail” here to log it.';
      };
      $('#pp-logged', d).onclick = function () { U.api('f.growth.proposal.logged', { partner_id: p.partner_id, subject: form.subject.value, body: form.body.value, template: dr.template }).then(function (j) { if (!j.ok) { msg.textContent = j.error; return; } toast('Logged: ' + p.org + ' moved to Contacted'); d.parentNode.remove(); getGrowth(true).then(function (g2) { drawPartners(body, g2); }); }); };
      if ($('#pp-send', d)) $('#pp-send', d).onclick = function () {
        if (holes()) { msg.textContent = 'Replace the [[fill in]] parts first.'; return; }
        if (!confirm('Send this proposal now to ' + p.email + ' (' + p.org + ') from your AP Villas account?\n\nOne email, to this one address. It cannot be unsent.')) return;
        var btn = this; btn.disabled = true;
        U.api('f.growth.proposal.send', { partner_id: p.partner_id, confirm_to: p.email, subject: form.subject.value, body: form.body.value, template: dr.template }).then(function (j) {
          if (!j.ok) { msg.textContent = j.error; btn.disabled = false; return; }
          toast('Sent to ' + j.result.to + ' (' + j.result.sends_today + ' today)'); d.parentNode.remove(); getGrowth(true).then(function (g2) { drawPartners(body, g2); });
        });
      };
    }).catch(function (e) { d.innerHTML = head('Proposal') + setupCard(e.message); });
  }

  // ------------------------------------------------------------ ad campaigns ------------------------------------------------------------
  function ads(body) {
    var r = pastRange();
    body.innerHTML = '<div class="fo-note" style="margin-bottom:14px"><b>Read-only tracker.</b> Results come from the ad platforms themselves: Meta (Facebook/Instagram) is read live once you connect a read-only token; Google Ads comes from its campaign report (CSV). Nothing here creates, changes or pays for an ad.</div>' +
      '<div id="ad-body">' + loading('Reading ad results for ' + dmy(r.from) + ' – ' + dmy(r.to) + '…') + '</div>';
    Promise.all([U.api('f.growth.ads', { from: r.from, to: r.to }), getGrowth()]).then(function (a) {
      var j = a[0], box = $('#ad-body'); if (!box) return;
      if (!j.ok) { box.innerHTML = setupCard(j.error); return; }
      var A = j.ads, rows = [];
      if (A.meta.connected) A.meta.rows.forEach(function (x) { rows.push({ platform: 'Meta', campaign: x.campaign, spend: x.spend, impressions: x.impressions, clicks: x.clicks, conversions: x.conversions }); });
      var agg = {}; A.imported.forEach(function (x) { var k = x.platform + '|' + x.campaign, o = agg[k] || (agg[k] = { platform: x.platform === 'google_ads' ? 'Google Ads' : x.platform === 'meta' ? 'Meta (import)' : 'Other', campaign: x.campaign, spend: 0, impressions: 0, clicks: 0, conversions: 0 }); ['spend', 'impressions', 'clicks', 'conversions'].forEach(function (f) { o[f] += Number(x[f]) || 0; }); });
      Object.keys(agg).forEach(function (k) { rows.push(agg[k]); });
      var T = rows.reduce(function (s, x) { s.spend += x.spend; s.impressions += x.impressions; s.clicks += x.clicks; s.conversions += x.conversions; return s; }, { spend: 0, impressions: 0, clicks: 0, conversions: 0 });
      var adBookings = ledger(r).filter(function (b) { return /google ad|ads|facebook|instagram|meta/i.test(b.acquisition_source || ''); });
      var planned = (S.data.campaigns || []).filter(function (c) { return c.channel === 'google_ads' || /meta|facebook|instagram/i.test(c.channel + ' ' + c.name); });
      box.innerHTML = '<div class="fo-grid fo-grid--kpi">' + kpi('Ad spend', rows.length ? inr(T.spend) : '—', 'platform figures') + kpi('Impressions', rows.length ? n0(T.impressions) : '—') + kpi('Clicks', rows.length ? n0(T.clicks) : '—', T.impressions ? 'CTR ' + pc(T.clicks / T.impressions) : '') +
        kpi('Cost per click', T.clicks ? inr(T.spend / T.clicks) : '—') + kpi('Conversions (platform)', rows.length ? n0(T.conversions) : '—', T.conversions ? inr(T.spend / T.conversions) + ' each' : 'leads, calls, messages') + kpi('Bookings citing an ad', String(adBookings.length), '“found us via” in your ledger') + '</div>' +
        '<div class="fo-card" style="margin-top:14px"><h3>Campaigns <small>' + esc(dmy(r.from)) + ' – ' + esc(dmy(r.to)) + ' (top date range)</small></h3>' +
        table(['Platform', 'Campaign', 'Spend', 'Impressions', 'Clicks', 'CTR', 'CPC', 'Conversions', 'Cost / conversion'], rows.sort(function (x, y) { return y.spend - x.spend; }).map(function (x) {
          return [esc(x.platform), esc(x.campaign), inr(x.spend), n0(x.impressions), n0(x.clicks), x.impressions ? pc(x.clicks / x.impressions) : '—', x.clicks ? inr(x.spend / x.clicks) : '—', n0(x.conversions), x.conversions ? inr(x.spend / x.conversions) : '—'];
        }), 'No ad results for this period. Connect Meta or import a Google Ads report below; until then this stays empty rather than showing estimates.', [2, 3, 4, 5, 6, 7, 8]) + '</div>' +
        '<div class="fo-grid fo-grid--2" style="margin-top:14px">' + card('Meta (Facebook / Instagram)', A.meta.connected ? 'connected · ' + (A.meta.fetched_at ? when(A.meta.fetched_at) : '') : 'not connected',
          A.meta.connected ? src(A.meta.source) : '<p class="fo-hint">' + esc(A.meta.reason) + '</p><ol class="fo-hint" style="line-height:1.7"><li>In Meta Business Settings → Users → System users, add a system user with access to your ad account.</li><li>Generate a token with only the <b>ads_read</b> permission.</li><li>In Apps Script → Project Settings → Script properties add <code>FO_META_TOKEN</code> (the token) and <code>FO_META_AD_ACCOUNT</code> (the ad account number, without “act_”).</li><li>Reload this tab. Results are cached for an hour.</li></ol>') +
        card('Google Ads', 'report import', '<p class="fo-hint">In Google Ads: Campaigns → set the dates → Segment → Time → Day → Download → CSV. Then pick the file here. Re-importing the same days replaces them.</p>' +
          (canEdit() ? '<div class="fo-toolbar"><input type="file" id="ad-file" accept=".csv,text/csv"><button class="btn btn--sm" id="ad-up">Import</button></div><div class="fo-msg" id="ad-msg"></div>' : '') +
          '<p class="fo-hint">The live Google Ads API needs an approved developer token; when you have one, ask Claude Code to switch this to a live read.</p>') + '</div>' +
        (planned.length ? '<div class="fo-card" style="margin-top:14px"><h3>Paid campaigns planned in Founder OS</h3>' + table(['Campaign', 'Dates', 'Budget / spent', 'Status'], planned.map(function (c) { return [esc(c.name), (c.start ? dm(c.start) : '—') + ' → ' + (c.end ? dm(c.end) : '—'), (c.budget !== '' ? inr(Number(c.budget)) : '—') + ' / ' + (c.spent !== '' ? inr(Number(c.spent)) : '—'), esc(c.status)]; }), '') + '</div>' : '');
      if ($('#ad-up')) $('#ad-up').onclick = function () {
        var fl = $('#ad-file').files[0], m = $('#ad-msg'); if (!fl) { m.textContent = 'Choose the CSV file first.'; return; }
        var rd = new FileReader(); rd.onload = function () {
          var parsed = parseAdsCsv(String(rd.result)); if (!parsed.length) { m.textContent = 'No rows with a Day and a Campaign column were found in this file.'; return; }
          U.api('f.growth.ads.import', { platform: 'google_ads', rows: parsed, source: 'Google Ads report CSV (' + fl.name.slice(0, 40) + ')' }).then(function (j2) { if (!j2.ok) { m.textContent = j2.error; return; } toast(j2.result.imported + ' rows imported'); ads(body); });
        }; rd.readAsText(fl);
      };
    }).catch(function (e) { var b = $('#ad-body'); if (b) b.innerHTML = setupCard(e.message); });
  }
  // ---------- CSV helpers ----------
  function csvRows(text) {
    var out = [], row = [], cur = '', q = false, sep = /\t/.test(text.split('\n').slice(0, 5).join('')) && !/,/.test(text.split('\n')[2] || '') ? '\t' : ',';
    text = text.replace(/^\uFEFF/, '');
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true; else if (ch === sep) { row.push(cur); cur = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); out.push(row); row = []; cur = ''; } else cur += ch;
    }
    if (cur || row.length) { row.push(cur); out.push(row); }
    return out;
  }
  function num(v) { var s = String(v == null ? '' : v).replace(/[₹$,%\s]|INR/g, ''); return s === '' || s === '--' || isNaN(Number(s)) ? 0 : Number(s); }
  function findHead(rows, need) { for (var i = 0; i < Math.min(rows.length, 12); i++) { var h = rows[i].map(function (x) { return x.trim().toLowerCase(); }); if (need.every(function (n) { return h.some(function (x) { return n.test(x); }); })) return i; } return -1; }
  function col(h, re) { for (var i = 0; i < h.length; i++) if (re.test(h[i])) return i; return -1; }
  function isoDay(v) { v = String(v || '').trim(); var m = v.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0]; var t = new Date(v); return isNaN(t) ? '' : t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2); }
  function parseAdsCsv(text) {
    var rows = csvRows(text), hi = findHead(rows, [/^(day|date)$/, /^campaign$/]); if (hi < 0) return [];
    var h = rows[hi].map(function (x) { return x.trim().toLowerCase(); }), cD = col(h, /^(day|date)$/), cC = col(h, /^campaign$/), cS = col(h, /^(cost|spend|amount spent)/), cI = col(h, /^impr/), cK = col(h, /^clicks$/), cV = col(h, /^conversions$/), cVal = col(h, /^(conv\. value|conversion value|all conv\. value)/);
    return rows.slice(hi + 1).filter(function (r) { return r[cD] && r[cC] && !/^total/i.test(r[cD] + r[cC]); }).map(function (r) {
      return { date: isoDay(r[cD]), campaign: r[cC].trim(), spend: cS >= 0 ? num(r[cS]) : 0, impressions: cI >= 0 ? num(r[cI]) : 0, clicks: cK >= 0 ? num(r[cK]) : 0, conversions: cV >= 0 ? num(r[cV]) : 0, conv_value: cVal >= 0 ? num(r[cVal]) : 0 };
    }).filter(function (r) { return r.date; });
  }
  function parseKwCsv(text) {
    var rows = csvRows(text), hi = findHead(rows, [/^keyword$/, /avg\. monthly searches|avg monthly searches/]); if (hi < 0) return [];
    var h = rows[hi].map(function (x) { return x.trim().toLowerCase(); }), cK = col(h, /^keyword$/), cA = col(h, /avg\.? monthly searches/), cC = col(h, /^competition$/), cL = col(h, /low range/), cH = col(h, /high range/);
    return rows.slice(hi + 1).filter(function (r) { return r[cK]; }).map(function (r) { return { keyword: r[cK].trim(), avg_monthly_searches: num(r[cA]), competition: cC >= 0 ? r[cC] : '', low_bid: cL >= 0 ? num(r[cL]) : '', high_bid: cH >= 0 ? num(r[cH]) : '' }; });
  }

  // ------------------------------------------------------------ campaign starter ------------------------------------------------------------
  var GOALS = [['festival', 'A festival or big date'], ['weekend', 'Weekend & holiday getaways'], ['groups', 'Big family & yatra groups'], ['corporate', 'Corporate & institution stays'], ['repeat', 'Past guests coming back']];
  var PLATFORMS = [['google_search', 'Google Search ads'], ['meta', 'Facebook / Instagram ads'], ['google_business', 'Google Business Profile post (free)'], ['whatsapp', 'WhatsApp status / broadcast (free)'], ['instagram_organic', 'Instagram post / reel (free)']];
  var LANDING = [['https://www.apvillasandresorts.in/', 'Home page'], ['https://www.apvillasandresorts.in/villas.html', 'All villas'], ['https://www.apvillasandresorts.in/villas/rudrangan-suites.html', 'Rudrangan Suites'], ['https://www.apvillasandresorts.in/aarti-packages.html', 'Aarti packages'], ['https://www.apvillasandresorts.in/contact.html', 'Contact']];
  function starter(body) {
    var up = I ? I.allEvents(S.data.events).filter(function (e) { return e.end >= today() && e.start <= M.addDays(today(), 120); }).slice(0, 12) : [];
    body.innerHTML = '<div class="fo-note" style="margin-bottom:14px"><b>Campaign starter:</b> pick a goal and a platform and get a ready kit: tracked link, ad text written only from your business facts, keyword ideas from your real Google searches and the upcoming dates. ' +
      'Launching stays yours: you paste the kit into Google Ads or Meta and set the budget there. Nothing here spends money.</div>' +
      '<div class="fo-card"><form class="fo-form" id="st-form" novalidate>' + fields([['goal', 'Goal', GOALS], ['platform', 'Platform', PLATFORMS], ['event', 'Date it is for', [['', '— none —']].concat(up.map(function (e) { return [e.start + '|' + e.end + '|' + e.name, e.name + ' (' + dm(e.start) + ')']; }))], ['landing', 'Landing page', LANDING], ['start', 'Start', 'date'], ['end', 'End', 'date'], ['budget', 'Your total budget cap ₹ (blank for free channels)', 'number']], { goal: 'festival', platform: 'google_search', start: today(), end: M.addDays(today(), 14) }) +
      '<div class="full"><button class="btn btn--primary" type="submit">Build the kit</button></div></form></div><div id="st-kit" style="margin-top:14px"></div>';
    var form = $('#st-form');
    form.event.onchange = function () { var v = this.value.split('|'); if (v[0]) { form.start.value = M.addDays(v[0], -21) < today() ? today() : M.addDays(v[0], -21); form.end.value = v[1] || v[0]; } };
    form.onsubmit = function (e) { e.preventDefault(); var o = collect(form); $('#st-kit').innerHTML = loading('Building…'); Promise.all([getFacts(), gscQueries().catch(function () { return null; }), getGrowth().catch(function () { return null; })]).then(function (a) { drawKit(o, a[0], a[1], a[2]); }).catch(function (err) { $('#st-kit').innerHTML = '<div class="fo-empty">' + esc(err.message) + '</div>'; }); };
  }
  function fit(list, max) { return list.filter(function (s, i) { return s && s.length <= max && list.indexOf(s) === i; }); }
  function drawKit(o, f, gsc, g) {
    var b = f.business || {}, sf = f.shared_facts || {}, gc = f.group_capacity || {}, prices = (f.villas || []).map(function (v) { return Number(v.from_price_inr_per_night) || 0; }).filter(Boolean), low = prices.length ? Math.min.apply(null, prices) : 0;
    var ev = o.event ? o.event.split('|')[2] : '', inc = (sf.included_in_every_villa || []).join(' ').toLowerCase();
    var heads = fit([ev ? ev.slice(0, 30) : '', 'Villas Near Mahakal, Ujjain', 'Within 2 km of Mahakaleshwar', 'Whole Private Villas in Ujjain', /shuttle/i.test(sf.mahakal_shuttle || '') ? 'Free Mahakal Shuttle' : '', /breakfast/.test(inc) ? 'Breakfast Included' : '',
      /caretaker/.test(inc) ? '24-Hour Private Caretaker' : '', sf.bhasma_aarti_help ? 'Bhasma Aarti Guidance' : '', gc.largest_single_villa_sleeps ? 'Villas for up to ' + gc.largest_single_villa_sleeps + ' Guests' : '', low ? 'From ₹' + low.toLocaleString('en-IN') + ' a Night' : '',
      'Book Direct on WhatsApp', 'AP Villas & Resorts Ujjain', /parking/.test(inc) ? 'Private Parking' : '', /kitchen/.test(inc) ? 'Full Kitchen in Every Villa' : '', o.goal === 'corporate' ? 'Corporate Stays in Ujjain' : '', o.goal === 'groups' ? 'Big Family & Group Stays' : ''], 30);
    var descs = fit(['Owner-run villas within 2 km of Mahakaleshwar Jyotirlinga. Breakfast and caretaker included.', 'Free villa-to-temple shuttle for guests, plus help with the Bhasma Aarti booking process.',
      gc.largest_single_villa_sleeps ? 'Whole villas for families and groups: one villa sleeps up to ' + gc.largest_single_villa_sleeps + ' guests.' : '', 'Message Apoorv on WhatsApp for dates and the best direct price.', low ? 'Private villas in Ujjain from ₹' + low.toLocaleString('en-IN') + ' a night. Book direct on WhatsApp.' : ''], 90);
    var qs = (gsc && gsc.queries) || [], stay = qs.filter(function (q) { return intent(q.query) === 'stay'; }).map(function (q) { return q.query; });
    var watch = (S.data.seo_keywords || []).map(function (k) { return k.keyword; }), vols = (g && g.kw_volumes) || [];
    var ideas = []; stay.concat(watch).concat(vols.filter(function (v) { return intent(v.keyword) === 'stay'; }).sort(function (a, c) { return c.avg_monthly_searches - a.avg_monthly_searches; }).map(function (v) { return v.keyword; })).forEach(function (k) { k = String(k).toLowerCase(); if (ideas.indexOf(k) < 0) ideas.push(k); });
    var volOf = {}; vols.forEach(function (v) { volOf[String(v.keyword).toLowerCase()] = v.avg_monthly_searches; });
    var name = (ev || label(GOALS, o.goal)) + ' · ' + label(PLATFORMS, o.platform), code = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 50);
    var chan = { google_search: 'google_ads', meta: 'facebook', google_business: 'google_business', whatsapp: 'whatsapp', instagram_organic: 'instagram' }[o.platform];
    var negatives = ['free', 'job', 'jobs', 'pdf', 'wallpaper', 'photo', 'live darshan', 'images', 'song', 'status video', 'dharamshala free', 'map'];
    var paid = o.platform === 'google_search' || o.platform === 'meta', launch = o.platform === 'google_search' ? ['Open Google Ads', 'https://ads.google.com/aw/campaigns/new'] : o.platform === 'meta' ? ['Open Meta Ads Manager', 'https://adsmanager.facebook.com/adsmanager/manage/campaigns'] : o.platform === 'google_business' ? ['Open Google Business Profile', 'https://business.google.com/'] : null;
    var kit = $('#st-kit');
    kit.innerHTML = '<div class="fo-grid fo-grid--2">' + card('Ad text', 'only from content/business-facts.json',
        (o.platform === 'google_search' ? '<p><b>Headlines</b> (max 30 characters each, Google needs 3–15):</p><ol>' + heads.map(function (h) { return '<li>' + esc(h) + ' <small class="fo-hint">' + h.length + '</small></li>'; }).join('') + '</ol><p><b>Descriptions</b> (max 90):</p><ol>' + descs.map(function (h) { return '<li>' + esc(h) + ' <small class="fo-hint">' + h.length + '</small></li>'; }).join('') + '</ol>'
          : '<p><b>Main text</b></p><p>' + esc((ev ? ev + ' in Ujjain? ' : '') + 'Stay in a whole private villa within 2 km of Mahakaleshwar Jyotirlinga. Breakfast, a 24-hour caretaker and the villa-to-temple shuttle are included, and we help with the Bhasma Aarti booking process. Message Apoorv on WhatsApp for dates and the direct price.') + '</p><p><b>Headline</b>: ' + esc(heads[1] || heads[0]) + '</p><p class="fo-hint">Use your own villa photos only (villas/&lt;villa&gt;/ in the website), never AI images.</p>')) +
      card('Tracked link & dates', name, '<input class="fo-input" readonly data-copy value="' + esc(o.landing + '?utm_source=' + ({ google_ads: 'google', facebook: 'facebook', google_business: 'google_business', whatsapp: 'whatsapp', instagram: 'instagram' }[chan]) + '&utm_medium=' + (paid ? 'cpc' : 'social') + '&utm_campaign=' + code) + '" style="width:100%;font-size:12px">' +
        '<p>' + esc(dmy(o.start)) + ' → ' + esc(dmy(o.end)) + (ev ? ' · for ' + esc(ev) : '') + '</p>' + (paid ? '<p>' + (o.budget ? 'Your budget cap: <b>' + inr(Number(o.budget)) + '</b> total' + (o.start && o.end ? ' ≈ ' + inr(Number(o.budget) / Math.max(1, M.days(o.start, o.end) + 1)) + ' a day' : '') + '. Set it as the campaign budget in the ad platform.' : '<span class="down">Set a budget cap before you launch.</span>') + '</p>' : '<p class="fo-hint">Free channel: no budget needed.</p>') +
        '<div class="fo-toolbar">' + (canEdit() ? '<button class="btn btn--primary" id="kit-save">Save as planned campaign</button>' : '') + (launch ? '<a class="btn" href="' + launch[1] + '" target="_blank" rel="noopener noreferrer">' + esc(launch[0]) + '</a>' : '') + '</div>' +
        '<p class="fo-hint">Saving adds it to SEO & marketing → Campaigns with status “planned”, so its visits and enquiries are tracked. Launching and paying happen only in the ad platform, by you.</p>') + '</div>' +
      (o.platform === 'google_search' ? '<div class="fo-grid fo-grid--2" style="margin-top:14px">' + card('Keyword ideas', 'from your real Google searches, watchlist and Keyword Planner', (ideas.length ? table(['Keyword', 'Monthly searches'], ideas.slice(0, 25).map(function (k) { return [esc(k), volOf[k] != null && volOf[k] !== '' ? n0(volOf[k]) : '<span class="fo-hint">import Keyword Planner</span>']; }), '', [1]) : '<div class="fo-empty">No stay-related searches yet (Search Console not connected or no data). Add keywords in SEO & marketing → Keywords, or import Keyword Planner in Search keywords.</div>') +
        '<p class="fo-hint">Use phrase match (“villa near mahakal”) and start with the stay keywords, not temple-information searches.</p>') +
        card('Negative keywords', 'stop paying for the wrong searches', '<p>' + negatives.map(esc).join(', ') + '</p><p class="fo-hint">These searches want free information, not a stay.</p>') + '</div>' : '');
    $$('[data-copy]', kit).forEach(function (i) { i.onclick = function () { i.select(); try { navigator.clipboard.writeText(i.value).then(function () { toast('Link copied'); }); } catch (e) {} }; });
    if ($('#kit-save')) $('#kit-save').onclick = function () {
      this.disabled = true;
      U.api('f.campaign.save', { record: { name: name, channel: chan, landing_url: o.landing, utm_campaign: code, utm_source: { google_ads: 'google', facebook: 'facebook', google_business: 'google_business', whatsapp: 'whatsapp', instagram: 'instagram' }[chan], utm_medium: paid ? 'cpc' : 'social', start: o.start, end: o.end, budget: paid ? o.budget : 0, spent: 0, status: 'planned', notes: 'Built with the campaign starter (' + label(GOALS, o.goal) + ').' } })
        .then(function (j) { if (!j.ok) { toast(j.error, true); return; } toast('Saved as a planned campaign'); U.load(true); });
    };
  }

  // ------------------------------------------------------------ search keywords (top 200) ------------------------------------------------------------
  var INTENTS = [['stay', 'Stay / booking', /hotel|stay|villa|room|homestay|home stay|resort|accommodation|lodg|dharamshala|dharmshala|guest ?house|airbnb|booking\.com|oyo|near mahakal|suite|rudrangan|ap villa|ap suite/i],
    ['aarti', 'Aarti / darshan', /bhasma|aarti|arti|darshan|ticket|vip|online booking|timing|time table|niyam/i], ['event', 'Festival / date', /mela|simhastha|kumbh|shivratri|sawan|shravan|navratri|diwali|holi|new year|31 dec|2026|2027|date|calendar|amavasya|purnima|ekadashi|nag panchami|hari har/i],
    ['plan', 'Trip planning', /how to|reach|distance|km|itinerary|plan|trip|tour|places|visit|things to do|omkareshwar|indore|train|bus|flight|weather|best time/i]];
  function intent(q) { for (var i = 0; i < INTENTS.length; i++) if (INTENTS[i][2].test(q)) return INTENTS[i][0]; return 'other'; }
  function gscQueries(days) {
    days = days || S.kwDays || 28; var to = M.addDays(today(), -1), from = M.addDays(to, -(days - 1)), key = from + to;
    if (S.gscKey === key && S.gsc) return Promise.resolve(S.gsc);
    return U.api('f.gsc', { from: from, to: to }).then(function (j) { if (!j.ok) throw new Error(j.error); S.gsc = j.gsc; S.gscKey = key; S.gscDays = days; return j.gsc; });
  }
  /** Shared with Website analytics → Search keywords. */
  function keywords(body) {
    var days = S.kwDays || 28;
    body.innerHTML = '<div class="fo-toolbar">Period ' + U.sel('kw-n', [['7', 'Last 7 days'], ['28', 'Last 28 days'], ['90', 'Last 90 days'], ['180', 'Last 6 months']], String(days)) + '<span class="fo-hint">Google Search Console · the last 2–3 days are still filling in</span></div><div id="kw-b">' + loading('Asking Search Console…') + '</div>';
    $('#kw-n').onchange = function () { S.kwDays = Number(this.value); keywords(body); };
    Promise.all([gscQueries(days), getGrowth().catch(function () { return null; })]).then(function (a) {
      var g = a[0], gr = a[1], box = $('#kw-b'); if (!box) return;
      if (!g.connected) { box.innerHTML = '<div class="fo-card"><h3>Search Console is not connected yet</h3><p>' + esc(g.reason || '') + '</p><p class="fo-hint">See SEO & marketing → Google search for the one-time permission step. Until then this list stays empty rather than showing estimates.</p></div>' + otaCard(gr); return; }
      var vols = {}; ((gr && gr.kw_volumes) || []).forEach(function (v) { vols[String(v.keyword).toLowerCase()] = v.avg_monthly_searches; });
      var q = g.queries || [], tot = q.reduce(function (s, x) { s.c += x.clicks; s.i += x.impressions; return s; }, { c: 0, i: 0 }), by = {};
      q.forEach(function (x) { var k = intent(x.query), o = by[k] || (by[k] = { n: 0, c: 0, i: 0 }); o.n++; o.c += x.clicks; o.i += x.impressions; });
      var stay = by.stay || { n: 0, c: 0, i: 0 };
      box.innerHTML = '<div class="fo-grid fo-grid--kpi">' + kpi('Different searches', n0(g.query_count), 'that showed your site') + kpi('Shown here', String(q.length), 'top ' + q.length + ' by clicks') + kpi('Clicks from Google', n0(g.totals.clicks), 'all searches') +
        kpi('Stay / booking searches', String(stay.n), n0(stay.c) + ' clicks · ' + n0(stay.i) + ' impressions') + kpi('Average position', String(g.totals.position || '—')) + '</div>' +
        '<div class="fo-card" style="margin-top:14px"><h3>What people searched <small>' + esc(dmy(g.from)) + ' – ' + esc(dmy(g.to)) + '</small><span class="fo-card__tools"><button class="btn btn--sm" id="kw-csv">CSV</button></span></h3>' +
        '<div class="fo-toolbar">' + INTENTS.concat([['other', 'Other']]).map(function (t) { var o = by[t[0]] || { n: 0, c: 0 }; return badge(t[1] + ': ' + o.n + ' searches, ' + n0(o.c) + ' clicks', t[0] === 'stay' ? 'gold' : 'muted'); }).join(' ') + '</div>' +
        table(['#', 'Search', 'Kind', 'Clicks', 'Impressions', 'CTR', 'Position', 'Monthly searches'], q.map(function (x, i) {
          var v = vols[x.query.toLowerCase()];
          return [i + 1, esc(x.query), esc(label(INTENTS.concat([['other', 'Other']]), intent(x.query))), n0(x.clicks), n0(x.impressions), pc(x.ctr), x.position, v != null && v !== '' ? n0(v) : '<span class="fo-hint">—</span>'];
        }), 'No searches in this period.', [0, 3, 4, 5, 6, 7]) +
        '<p class="fo-hint">Source: Google Search Console, fetched ' + when(g.fetched_at) + ' (cached 6 hours). Google hides very rare searches for privacy, so the list covers most but not all clicks. “Kind” is a word-match label, not Google\'s. Monthly searches come from your Keyword Planner import when one exists.</p></div>' +
        otaCard(gr);
      $('#kw-csv').onclick = function () { U.csvDownload('ap-villas-search-keywords-' + g.from + '-' + g.to, ['Rank', 'Search', 'Kind', 'Clicks', 'Impressions', 'CTR', 'Position', 'Monthly searches (Keyword Planner)'], q.map(function (x, i) { return [i + 1, x.query, intent(x.query), x.clicks, x.impressions, x.ctr, x.position, vols[x.query.toLowerCase()] == null ? '' : vols[x.query.toLowerCase()]]; })); };
      wireKw(body);
    }).catch(function (e) { var b = $('#kw-b'); if (b) b.innerHTML = '<div class="fo-empty">' + esc(e.message) + '</div>'; });
  }
  function otaCard(gr) {
    var n = gr ? gr.kw_volumes.length : 0;
    return '<div class="fo-grid fo-grid--2" style="margin-top:14px">' + card('Searches on booking sites (OTAs)', 'what can and cannot be measured',
        '<p><b>Booking.com, MakeMyTrip, Goibibo, Agoda and Airbnb do not share the words guests typed before booking you</b>, so an exact “top 200 OTA search terms” list does not exist for any hotel. Showing one would be invented.</p>' +
        '<p>What they do show, in each extranet:</p><ul class="fo-hint" style="line-height:1.7"><li><b>Booking.com</b> → Analytics → Search results score, Market insights (where guests search from, dates, length of stay).</li><li><b>MakeMyTrip / Goibibo</b> → InGo-MMT Connect → Performance (listing views, clicks, conversion) and Rate shopper.</li><li><b>Airbnb</b> → Insights → Conversion (search impressions, listing views, bookings).</li></ul>' +
        '<p class="fo-hint">The closest real measure of what people search before booking a stay in Ujjain is Google itself: the list above (your site) and Keyword Planner volumes (the whole market).</p>') +
      card('Keyword Planner volumes', n ? n + ' keywords imported' : 'not imported yet', '<p class="fo-hint">Google Ads → Tools → Keyword Planner → “Discover new keywords” (e.g. hotels in ujjain, stay near mahakal, ujjain villa) → Download keyword ideas → CSV. Free with a Google Ads account; no ad has to run.</p>' +
        (canEdit() ? '<div class="fo-toolbar"><input type="file" id="kw-file" accept=".csv,text/csv,.tsv"><button class="btn btn--sm" id="kw-up">Import</button></div><div class="fo-msg" id="kw-msg"></div>' : '') +
        (n ? table(['Keyword', 'Monthly searches', 'Competition'], gr.kw_volumes.slice().sort(function (a, b) { return b.avg_monthly_searches - a.avg_monthly_searches; }).slice(0, 15).map(function (v) { return [esc(v.keyword), n0(v.avg_monthly_searches), esc(v.competition || '')]; }), '', [1]) + src('Google Ads Keyword Planner, imported ' + dmy(gr.kw_volumes[0].imported_at)) : '')) + '</div>';
  }
  function wireKw(body) {
    if (!$('#kw-up')) return;
    $('#kw-up').onclick = function () {
      var fl = $('#kw-file').files[0], m = $('#kw-msg'); if (!fl) { m.textContent = 'Choose the file first.'; return; }
      var rd = new FileReader(); rd.onload = function () {
        var rows = parseKwCsv(String(rd.result)); if (!rows.length) { m.textContent = 'No “Keyword” and “Avg. monthly searches” columns were found in this file.'; return; }
        U.api('f.growth.kw.import', { rows: rows }).then(function (j) { if (!j.ok) { m.textContent = serverMissing(j.error) ? 'The server update for Growth & strategy is not installed yet (see Growth & strategy → B2B partners).' : j.error; return; } toast(j.result.imported + ' keywords imported'); getGrowth(true).then(function () { keywords(body); }); });
      };
      // Keyword Planner exports are UTF-16 tab-separated; read as UTF-16 when the file starts with its byte-order mark
      var head = new FileReader(); head.onload = function () { var b = new Uint8Array(head.result); rd.readAsText(fl, b[0] === 0xFF && b[1] === 0xFE ? 'utf-16le' : 'utf-8'); }; head.readAsArrayBuffer(fl.slice(0, 2));
    };
  }

  // ------------------------------------------------------------ growth plan ------------------------------------------------------------
  function plan(body) {
    var up = I ? I.allEvents(S.data.events).filter(function (e) { return e.start >= today() && e.start <= M.addDays(today(), 120) && e.kind !== 'long_weekend'; }).slice(0, 10) : [];
    var g = S.growth, nPartners = g ? g.partners.length : null, nContacted = g ? g.partners.filter(function (p) { return ['contacted', 'replied', 'meeting', 'partner'].indexOf(p.stage) >= 0; }).length : null;
    var r = U.currentRange(), list = ledger(r), direct = list.filter(function (b) { return M.isDirect(b.channel, S.data.channels); }).length;
    var steps = [
      ['Grow the direct share', list.length ? 'Now ' + pc(direct / list.length, 0) + ' of bookings in the top date range are direct. Every OTA guest who rebooks on WhatsApp keeps the commission: give each OTA guest your WhatsApp card at check-out and a reason to book direct next time (only offers you decide).' : 'No bookings in the top date range yet.', 'you'],
      ['B2B partners: agencies, tour operators, tourism bodies, corporates', nPartners == null ? 'Open B2B partners to start.' : nPartners + ' on the list, ' + nContacted + ' contacted. Aim for a few personal proposals a week and a follow-up after 5–7 days.', 'here'],
      ['Google Business Profile', 'The biggest free source of “stay near Mahakal” bookings: correct pin, real photos, WhatsApp link, weekly posts (the campaign starter writes them), and ask happy guests for reviews.', 'you'],
      ['Festival calendar campaigns', up.length ? 'Start promoting about 3 weeks before: ' + up.slice(0, 5).map(function (e) { return e.name + ' (' + dm(e.start) + ', start by ' + dm(M.addDays(e.start, -21)) + ')'; }).join('; ') + '.' : 'No dated events in the next 4 months in Trends & events.', 'here'],
      ['Search: write for the searches people really make', 'Search keywords shows the real queries; stay/booking searches in positions 4–20 are the fastest wins. Queue them as blog topics in SEO & marketing.', 'here'],
      ['Paid ads only with a cap and a tracked link', 'Start small on festival dates. Build the kit in Campaign starter, set the budget yourself in Google Ads or Meta, and connect results in Ad campaigns.', 'your decision'],
      ['Past guests', 'Repeat stays cost nothing to win. Message past guests only if they agreed to hear from you (WhatsApp opt-in), before the big dates.', 'you'],
      ['OTA listings match the website', 'Same facts and first photos everywhere (shuttle, breakfast, caretaker, distance), and watch each extranet\'s own insights (see Search keywords).', 'you'],
    ];
    body.innerHTML = '<div class="fo-card"><h3>Growth plan <small>free first, paid only by your decision</small></h3>' + table(['Step', 'Where it stands / how', 'Who'], steps.map(function (s) { return ['<b>' + esc(s[0]) + '</b>', '<small>' + esc(s[1]) + '</small>', badge(s[2], s[2] === 'you' ? 'gold' : s[2] === 'your decision' ? 'warn' : '')]; }), '') +
      '<p class="fo-hint">Figures on this page come from your ledger, Trends & events and the partner list; the advice is general practice, not a forecast.</p></div>';
  }

  U.VIEWS.growth = viewGrowth;
  U.growthKeywords = keywords;
})();
