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
      '<li>Open the Apps Script project <b>“AP Villas E-Check-in”</b>.</li><li>Replace the file <b>FoCore</b> with <code>docs/founder-os/FoCore.gs</code> from GitHub (it adds 5 sheet tabs and the new routes).</li>' +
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
    var T = U.tabs('growth', [['overview', 'Scorecard'], ['partners', 'B2B partners'], ['queue', 'Outreach queue'], ['book', 'Record book'], ['ads', 'Ad campaigns'], ['lab', 'Marketing lab'], ['starter', 'Campaign starter'], ['keywords', 'Search keywords'], ['plan', 'Plan & research']]);
    page.innerHTML = U.hello('Growth & strategy', 'Where bookings come from, who to partner with, what ads and searches bring, and what to do next. Real data only; nothing is sent, published or paid for unless you click it yourself.') + T.html + '<div id="gr"></div>';
    U.wireTabs(page, 'growth');
    ({ overview: overview, partners: partners, queue: queue, book: book, ads: ads, lab: lab, starter: starter, keywords: keywords, plan: plan }[T.cur] || overview)($('#gr'));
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
        return ['<button class="fo-linkbtn" data-open-p="' + esc(p.partner_id) + '"><b>' + esc(p.org) + '</b></button><br><small class="fo-hint">' + esc(p.city || '') + (p.website ? ' · ' + ext(p.website) : '') + '</small>' + (p.why ? '<br><small>' + esc(p.why) + '</small>' : ''),
          esc(label(KINDS, p.kind)),
          (p.email ? esc(p.email) : '<span class="fo-hint">no email yet</span>') + (p.phone ? '<br><small>' + esc(p.phone) + '</small>' : '') + (p.poc_name || p.poc_role ? '<br><small>' + esc([p.poc_name, p.poc_role].filter(Boolean).join(', ')) + '</small>' : '') + (p.source_url ? '<br><small>' + ext(p.source_url, 'source') + (p.verified_at ? ' · checked ' + esc(dm(p.verified_at)) : '') + '</small>' : ''),
          badge(label(STAGES, p.stage), p.stage === 'partner' ? '' : p.stage === 'do_not_contact' || p.stage === 'not_a_fit' ? 'muted' : p.stage === 'prospect' ? 'muted' : 'gold') + (p.last_contact ? '<br><small class="fo-hint">last ' + esc(dm(p.last_contact)) + '</small>' : ''),
          '<small>' + esc(p.next_step || '') + (p.next_date ? ' ' + esc(dm(p.next_date)) : '') + '</small>',
          ed ? '<button class="btn btn--sm" data-prop="' + esc(p.partner_id) + '"' + (p.stage === 'do_not_contact' ? ' disabled' : '') + '>Proposal</button> <button class="btn btn--sm" data-edit="' + esc(p.partner_id) + '">Edit</button>' : ''];
      }), g.partners.length ? 'Nothing matches these filters.' : 'No partners yet. Start with “Add researched starter list” (20 organisations with contacts checked on their own sites on 21 Dec 2026) or “Find partners”.') + '</div>';
    function refilter() { S.growthFilter = { kind: $('#pt-k').value, stage: $('#pt-s').value, q: $('#pt-q').value }; drawPartners(body, g); }
    $('#pt-k').onchange = refilter; $('#pt-s').onchange = refilter; $('#pt-q').onchange = refilter;
    $('#pt-csv').onclick = function () { U.csvDownload('ap-villas-partners', ['Organisation', 'Kind', 'City', 'Website', 'Email', 'Phone', 'Contact person', 'Role', 'Source', 'Checked', 'Stage', 'Next step', 'Next date', 'Last contact'], rows.map(function (p) { return [p.org, label(KINDS, p.kind), p.city, p.website, p.email, p.phone, p.poc_name, p.poc_role, p.source_url, p.verified_at, label(STAGES, p.stage), p.next_step, p.next_date, p.last_contact]; })); };
    if (!ed) { $$('[data-open-p]', body).forEach(function (b) { b.onclick = function () { partnerCard(body, b.dataset.openP); }; }); return; }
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
    $$('[data-open-p]', body).forEach(function (b) { b.onclick = function () { partnerCard(body, b.dataset.openP); }; });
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
    var dist = String(sf.distance_to_mahakaleshwar || '').replace(/\s*\(owner confirmed[^)]*\)/, '').replace(/\.\s*$/, '');
    var intro = 'I am Apoorv, founder of ' + b.name + ' in Ujjain. We run ' + (b.villa_count || 'five') + ' owner-operated villas near Mahakaleshwar Jyotirlinga.' + (dist ? ' ' + dist + '.' : '');
    var what = 'What every stay includes: ' + included(f) + '. ' + (sf.mahakal_shuttle ? sf.mahakal_shuttle + '. ' : '') + (sf.bhasma_aarti_help ? 'Our caretaker helps guests with the Bhasma Aarti booking process and the early-morning drop.' : '');
    var cap = gc.largest_single_villa_sleeps ? 'For groups, our largest villa sleeps up to ' + gc.largest_single_villa_sleeps + ' guests, and all five together sleep ' + gc.all_five_villas_combined_sleeps + '.' : '';
    var terms, subject, ask;
    if (kind === 'travel_agency' || kind === 'tour_operator') {
      subject = 'Stay partner for your Ujjain–Mahakal packages: ' + b.name;
      ask = 'I saw that ' + p.org + ' arranges trips that include Ujjain. We would like to be a stay option for your Ujjain guests, especially families and groups who want a whole villa near the temple.';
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
  /** Short, polite follow-up to the last email; same facts and opt-out rules as the proposal. */
  function followUpFor(p, f, offer, fu) {
    var b = f.business || {}, greet = p.poc_name ? 'Dear ' + p.poc_name + ',' : 'Dear ' + p.org + ' team,';
    var body = fu.n === 1
      ? greet + '\n\nI wrote to you on ' + dmy(fu.last) + ' about ' + b.name + ' as a stay partner for your guests in Ujjain. I know inboxes are busy, so I am following up once.\n\n' +
        'We are owner-run villas near Mahakaleshwar Jyotirlinga, with breakfast, a caretaker and the temple shuttle included, and whole villas for families and groups. Photos and details: ' + b.website + '\n\n' +
        'Would a 10-minute call this week suit you? You can also reach me on WhatsApp at ' + b.whatsapp_number + '.\n\nWarm regards,\n' + (offer.signature || 'Apoorv Singh, Founder, ' + b.name)
      : greet + '\n\nThis is my last note about a stay partnership with ' + b.name + ' in Ujjain, so I will not fill your inbox. If guests of yours ever need a whole villa near Mahakal, my WhatsApp is ' + b.whatsapp_number + ' and our villas are at ' + b.website + '.\n\nWarm regards,\n' + (offer.signature || 'Apoorv Singh, Founder, ' + b.name);
    return { subject: 'Re: stay partnership with ' + b.name, body: body, template: 'growth_followup_' + fu.n };
  }
  function proposal(body, p, fu, after) {
    var d = U.drawer(head((fu ? 'Follow-up ' + fu.n + ' to ' : 'Proposal to ') + p.org) + loading('Writing the draft from your business facts…'));
    Promise.all([getFacts(), getGrowth()]).then(function (a) {
      var f = a[0], g = a[1], dr = fu ? followUpFor(p, f, g.offer || {}, fu) : draftFor(p, f, g.offer || {}), sent = (g.messages || []).filter(function (m) { return m.contact_id === p.partner_id; });
      d.innerHTML = head((fu ? 'Follow-up ' + fu.n + ' to ' : 'Proposal to ') + p.org) +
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
      $('#pp-logged', d).onclick = function () { U.api('f.growth.proposal.logged', { partner_id: p.partner_id, subject: form.subject.value, body: form.body.value, template: dr.template }).then(function (j) { if (!j.ok) { msg.textContent = j.error; return; } toast('Logged: ' + p.org + ' moved to Contacted'); d.parentNode.remove(); getGrowth(true).then(function (g2) { (after || drawPartners)(body, g2); }); }); };
      if ($('#pp-send', d)) $('#pp-send', d).onclick = function () {
        if (holes()) { msg.textContent = 'Replace the [[fill in]] parts first.'; return; }
        if (!confirm('Send this proposal now to ' + p.email + ' (' + p.org + ') from your AP Villas account?\n\nOne email, to this one address. It cannot be unsent.')) return;
        var btn = this; btn.disabled = true;
        U.api('f.growth.proposal.send', { partner_id: p.partner_id, confirm_to: p.email, subject: form.subject.value, body: form.body.value, template: dr.template }).then(function (j) {
          if (!j.ok) { msg.textContent = j.error; btn.disabled = false; return; }
          toast('Sent to ' + j.result.to + ' (' + j.result.sends_today + ' today)'); d.parentNode.remove(); getGrowth(true).then(function (g2) { (after || drawPartners)(body, g2); });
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
        kpi('Cost per click', T.clicks ? inr(T.spend / T.clicks) : '—') + kpi('Conversions (platform)', rows.length ? n0(T.conversions) : '—', T.conversions ? inr(T.spend / T.conversions) + ' each' : 'leads, calls, messages') + kpi('Bookings via Instagram / Facebook / ads', String(adBookings.length), '“found us via” in your ledger; includes unpaid posts') + '</div>' +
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
  // ------------------------------------------------------------ marketing lab (Dec 2026) ------------------------------------------------------------
  // Monte Carlo of the monthly marketing mix from the Dec 2026 plan PDF, re-run on your own figures as they come in.
  function lab(body) {
    var L = window.FoMarketingLab; if (!L) { body.innerHTML = setupCard('Marketing lab file missing: reload the page.'); return; }
    var st = S.labMix || { google: 4200, meta: 1800, justdial: false, fee: 3000, horizon: 3 };
    body.innerHTML = loading('Running 4,000 simulations per plan…');
    getGrowth().catch(function () { return { ad_stats: [] }; }).then(function (g) {
      var D0 = S.data, t0 = today(), cal = L.calibrate(D0, g.ad_stats || [], t0), P = cal.params, mi = I ? I.marketIndex(D0) : { ok: false, index: {} };
      var months = L.nextMonths(t0, st.horizon), idx = mi.ok ? mi.index : {};
      var mine = { key: 'mine', label: 'Your mix', google: Number(st.google) || 0, meta: Number(st.meta) || 0, justdial: !!st.justdial, justdial_fee: Number(st.fee) || 3000 };
      var plans = L.PRESETS.concat([mine]).map(function (pl) { return { pl: pl, r: L.simulate({ params: P, mix: Object.assign({ justdial_fee: Number(st.fee) || 3000 }, pl), months: months, index: idx, n: 4000 }) }; });
      var midV = Math.sqrt(P.value_p10 * P.value_p90), be = (Number(st.fee) || 3000) * 1.18 / (midV * P.margin[1]);
      var jdStart = (function () { try { return localStorage.getItem('fo_jd_start') || ''; } catch (e) { return ''; } })();
      var jt = jdStart ? L.justdialTrack(D0, D0.crm_leads || [], jdStart, t0, Number(st.fee) || 3000, midV, P.margin[1]) : null;
      body.innerHTML = '<div class="fo-note" style="margin-bottom:14px"><b>What this is:</b> the model from your Dec 2026 performance marketing plan, simulated 4,000 times per plan over ' + months.join(', ') + (mi.ok ? ', shaped by the Ujjain market season (' + esc(mi.label) + ')' : '') + '. Results are incremental bookings and profit after ad spend and GST, a range, not a promise. Ranges are assumptions until your own figures replace them.</div>' +
        '<div class="fo-grid fo-grid--2">' + card('Your mix', 'per month, ₹ incl. GST', '<div class="fo-form">' +
          '<label class="fo-field">Google Search (₹)<input id="lb-g" type="number" min="0" step="100" value="' + esc(st.google) + '"></label><label class="fo-field">Meta click-to-WhatsApp / retargeting (₹)<input id="lb-m" type="number" min="0" step="100" value="' + esc(st.meta) + '"></label>' +
          '<label class="fo-field">Justdial plan (₹ before GST)<input id="lb-f" type="number" min="0" step="100" value="' + esc(st.fee) + '"></label><label class="fo-field">Include Justdial' + '<select id="lb-j"><option value="0"' + (st.justdial ? '' : ' selected') + '>No</option><option value="1"' + (st.justdial ? ' selected' : '') + '>Yes</option></select></label>' +
          '<label class="fo-field">Months ahead<select id="lb-h">' + [1, 3, 6, 12].map(function (k) { return '<option' + (k === st.horizon ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></label></div><button class="btn btn--primary" id="lb-run">Run</button>') +
          card('Inputs', cal.measured.length ? cal.measured.length + ' measured from your data' : 'all from the plan', '<ul style="line-height:1.6;padding-left:18px;margin:0">' + cal.measured.map(function (x) { return '<li>' + badge('measured') + ' ' + esc(x) + '</li>'; }).join('') + cal.notes.map(function (x) { return '<li>' + badge('assumption', 'muted') + ' ' + esc(x) + '</li>'; }).join('') +
            '<li>' + badge('assumption', 'muted') + ' Enquiry → booking ' + Math.round(P.google.close[0] * 100) + '–' + Math.round(P.google.close[2] * 100) + '% and how many ad bookings are truly extra (' + Math.round(P.google.incr[0] * 100) + '–' + Math.round(P.google.incr[2] * 100) + '%) until leads are tracked to bookings.</li></ul>' +
            '<p class="fo-hint">To make this sharper: import Google Ads reports in Ad campaigns, log every enquiry as a lead with where it came from (Google ad, Meta ad, Justdial), and fill “Found us via” on each booking.</p>') + '</div>' +
        '<div class="fo-card" style="margin-top:14px"><h3>Plans compared <small>average month over the next ' + months.length + ' month' + (months.length > 1 ? 's' : '') + '</small></h3>' +
        table(['Plan', 'Spend', 'Extra bookings', 'Extra revenue', 'Profit after spend (P10 – P90)', 'Chance of profit', 'Cost per booking'], plans.map(function (x) {
          var r = x.r; return ['<b>' + esc(x.pl.label) + '</b>', inr(r.spend), (Math.round(r.bookings * 10) / 10).toFixed(1), inr(r.revenue), inr(r.net_mean) + ' <small class="fo-hint">(' + inr(r.net_p10) + ' – ' + inr(r.net_p90) + ')</small>', pc(r.p_profit, 0), r.cost_per_booking ? inr(r.cost_per_booking) : '—'];
        }), '', [1, 2, 3, 4, 5, 6]) + '<p class="fo-hint">Profit = extra revenue × margin after stay costs − ad spend (with 18% GST). Bookings arrive one at a time, so a single month can easily show zero even when the plan pays over a season.</p></div>' +
        '<div class="fo-grid fo-grid--2" style="margin-top:14px">' + card('Justdial test', 'go / stop by the numbers',
          '<p>Break-even: <b>' + (Math.round(be * 100) / 100) + ' bookings a month</b> (one every ' + Math.max(1, Math.round(1 / be * 10) / 10) + ' months) at ₹' + Math.round((Number(st.fee) || 3000) * 1.18).toLocaleString('en-IN') + ' a month incl. GST.</p>' +
          (jt ? table(['Since', 'Justdial leads logged', 'Bookings “found us via Justdial”', 'Paid so far', 'Verdict'], [[esc(jdStart), jt.leads, jt.bookings, inr(jt.cost), esc(jt.verdict)]], '') : '<p class="fo-hint">Not started. If you start a Justdial plan, set its start date so this card tracks it.</p>') +
          '<div class="fo-toolbar"><input type="date" id="lb-jd" value="' + esc(jdStart) + '"><button class="btn btn--sm" id="lb-jd-go">Save start date</button></div>' +
          '<p class="fo-hint">Rule from the plan: after 90 days keep it only with 2+ bookings at ₹4,500 or less each; otherwise stop. Log each Justdial call as a lead with source “Justdial”.</p>') +
        card('Scale or stop rules', 'check on the 1st of each month', '<ul style="line-height:1.7;padding-left:18px;margin:0">' +
          '<li><b>Google Search:</b> after 30 days and 150+ clicks, keep a keyword group only if its cost per enquiry is under ₹500; raise the budget by ₹1,000 when cost per booking stays under ₹2,500 for a month.</li>' +
          '<li><b>Meta:</b> keep retargeting if it brings 1+ booking a month; pause cold audiences whose chats cost over ₹90.</li>' +
          '<li><b>Prices:</b> ads never discount the room; offer the direct-booking benefit instead and keep OTA prices in line.</li>' +
          '<li><b>Seasons:</b> raise spend 3 weeks before months the market index marks above 1.05.</li></ul>') + '</div>';
      $('#lb-run').onclick = function () { S.labMix = { google: Number($('#lb-g').value) || 0, meta: Number($('#lb-m').value) || 0, fee: Number($('#lb-f').value) || 0, justdial: $('#lb-j').value === '1', horizon: Number($('#lb-h').value) || 3 }; lab(body); };
      $('#lb-jd-go').onclick = function () { try { var v = $('#lb-jd').value; if (v) localStorage.setItem('fo_jd_start', v); else localStorage.removeItem('fo_jd_start'); } catch (e) {} lab(body); };
    });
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

  // ------------------------------------------------------------ partner card: contacts, history, log ------------------------------------------------------------
  var LOG_KINDS = [['call', 'Phone call'], ['whatsapp', 'WhatsApp'], ['meeting', 'Meeting'], ['email_in', 'Email from them'], ['email_out', 'Email to them (outside Founder OS)'], ['visit', 'Visit'], ['note', 'Note']];
  function history(g, id) {
    var h = (g.log || []).filter(function (l) { return l.partner_id === id; }).map(function (l) { return { at: l.at, kind: label(LOG_KINDS, l.kind), text: l.summary + (l.outcome ? ' → ' + l.outcome : ''), next: l.next_step ? l.next_step + (l.next_date ? ' (' + dm(l.next_date) + ')' : '') : '', by: l.by }; })
      .concat((g.messages || []).filter(function (m) { return m.contact_id === id; }).map(function (m) { return { at: m.at, kind: 'Email sent (' + m.status + ')', text: m.subject, next: '', by: m.by }; }));
    return h.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
  }
  function partnerCard(body, id) {
    getGrowth().then(function (g) {
      var p = g.partners.filter(function (x) { return x.partner_id === id; })[0]; if (!p) return toast('Partner not found', true);
      var cs = (g.contacts || []).filter(function (c) { return c.partner_id === id; }), h = history(g, id), ed = canEdit();
      var d = U.drawer(head(p.org) +
        '<div class="fo-hint" style="margin-bottom:10px">' + esc(label(KINDS, p.kind)) + ' · ' + esc(p.city || '') + (p.website ? ' · ' + ext(p.website) : '') + ' · ' + badge(label(STAGES, p.stage), 'gold') + '</div>' +
        card('People', 'only as their own pages list them', table(['Name', 'Role', 'Contact', ''], cs.map(function (c) { return [esc(c.name) + (c.is_main === 'yes' ? ' ' + badge('main') : ''), esc(c.role), esc([c.email, c.phone].filter(Boolean).join(' · ') || '—') + '<br><small>' + ext(c.source_url, 'source') + '</small>', ed && c.is_main !== 'yes' ? '<button class="btn btn--sm" data-main="' + esc(c.contact_id) + '">Make main</button>' : '']; }), 'No named people saved yet.') +
          (ed ? '<div class="fo-toolbar">' + (p.website ? '<button class="btn btn--sm" id="pc-find">Find people on their website</button>' : '<span class="fo-hint">Add their website (Edit) to look for people.</span>') + '</div><div id="pc-res"></div>' : '')) +
        card('Record book', h.length + ' entries', table(['When', 'What', 'Details', 'Next'], h.map(function (x) { return [esc(dmy(x.at)), esc(x.kind), esc(x.text), esc(x.next)]; }), 'Nothing recorded yet.') +
          (ed ? '<form class="fo-form" id="pc-log" novalidate>' + fields([['kind', 'What happened', LOG_KINDS], ['stage', 'Stage now', STAGES], ['summary', 'Details', 'area'], ['outcome', 'Outcome', 'text'], ['next_step', 'Next step', 'text'], ['next_date', 'Next step date', 'date']], { kind: 'call', stage: p.stage }) +
            '<div class="full"><div class="fo-msg" id="pc-msg"></div><button class="btn btn--primary" type="submit">Add to record book</button></div></form>' : '')) +
        (ed ? '<div class="fo-toolbar" style="margin-top:10px"><button class="btn" id="pc-prop"' + (p.email && p.stage !== 'do_not_contact' ? '' : ' disabled') + '>Write a proposal</button><button class="btn" id="pc-edit">Edit details</button></div>' : ''));
      if (!ed) return;
      $('#pc-prop', d).onclick = function () {   // already written to: the button writes the next follow-up instead of a second proposal
        var sent = (g.messages || []).filter(function (m) { return m.contact_id === p.partner_id && m.direction === 'out' && /^sent/.test(m.status); }).map(function (m) { return String(m.at).slice(0, 10); }).sort();
        d.parentNode.remove(); proposal(body, p, sent.length && sent.length <= 2 ? { n: sent.length, last: sent[sent.length - 1] } : null);
      };
      $('#pc-edit', d).onclick = function () { d.parentNode.remove(); partnerForm(body, p); };
      $$('[data-main]', d).forEach(function (b) { b.onclick = function () { var c = cs.filter(function (x) { return x.contact_id === b.dataset.main; })[0]; U.api('f.growth.contact.save', { record: Object.assign({}, c, { is_main: 'yes' }) }).then(function (j) { if (!j.ok) return toast(j.error, true); toast(c.name + ' is now the main contact'); d.parentNode.remove(); getGrowth(true).then(function () { partnerCard(body, id); }); }); }; });
      $('#pc-log', d).onsubmit = function (e) {
        e.preventDefault(); var o = collect(this); o.partner_id = id;
        U.api('f.growth.log', { record: o }).then(function (j) { if (!j.ok) { $('#pc-msg', d).textContent = j.error; return; } toast('Added to the record book'); d.parentNode.remove(); getGrowth(true).then(function (g2) { if ($('#pt-k')) drawPartners(body, g2); partnerCard(body, id); }); });
      };
      if ($('#pc-find', d)) $('#pc-find', d).onclick = function () {
        var res = $('#pc-res', d); res.innerHTML = loading('Reading their team, leadership and contact pages…');
        U.api('f.growth.people', { website: p.website }).then(function (j) {
          if (!j.ok) { res.innerHTML = '<div class="fo-empty">' + esc(serverMissing(j.error) ? 'The server update is not installed yet (see B2B partners).' : j.error) + '</div>'; return; }
          var r = j.people;
          res.innerHTML = '<p class="fo-hint">' + r.pages.length + ' page(s) read on ' + esc(r.host) + '. Only names printed next to a role are shown; check each one on its page before writing.</p>' +
            table(['Name', 'Role', 'Email on the page', ''], r.people.map(function (x, i) { return [esc(x.name), esc(x.role), esc(x.email || '—') + '<br><small>' + ext(x.page, 'page') + '</small>', '<button class="btn btn--sm" data-save-c="' + i + '">Save</button> <button class="btn btn--sm" data-main-c="' + i + '">Save as main</button>']; }), 'No named people with a role on these pages. Many small agencies list only a general email: use that, or call.') +
            (r.emails.length ? '<p class="fo-hint">Emails on these pages: ' + r.emails.map(function (e) { return esc(e.email); }).join(', ') + '</p>' : '');
          function save(i, main) { var x = r.people[i]; U.api('f.growth.contact.save', { record: { partner_id: id, name: x.name, role: x.role, email: x.email, source_url: x.page, is_main: main ? 'yes' : '' } }).then(function (j2) { if (!j2.ok) return toast(j2.error, true); toast('Saved ' + x.name); d.parentNode.remove(); getGrowth(true).then(function () { partnerCard(body, id); }); }); }
          $$('[data-save-c]', res).forEach(function (b) { b.onclick = function () { save(+b.dataset.saveC, false); }; });
          $$('[data-main-c]', res).forEach(function (b) { b.onclick = function () { save(+b.dataset.mainC, true); }; });
        });
      };
    }).catch(function (e) { toast(serverMissing(e.message) ? 'The server update is not installed yet.' : e.message, true); });
  }

  // ------------------------------------------------------------ outreach queue (follow-up engine) ------------------------------------------------------------
  function queue(body) {
    body.innerHTML = loading('Building today\'s outreach queue…');
    getGrowth(true).then(function (g) { drawQueue(body, g); }).catch(function (e) { body.innerHTML = setupCard(e.message); });
  }
  function drawQueue(body, g) {
    var q = g.queue || [], fus = q.filter(function (x) { return x.kind === 'follow_up'; }), first = q.filter(function (x) { return x.kind === 'first'; }), left = Math.max(0, g.sends_per_day - g.sends_today);
    function row(x) { return ['<button class="fo-linkbtn" data-open-p="' + esc(x.partner_id) + '"><b>' + esc(x.org) + '</b></button>', esc(x.email), x.kind === 'first' ? 'First proposal' : 'Follow-up ' + x.n + ' <small class="fo-hint">(last email ' + esc(dm(x.last_sent)) + ')</small>', canEdit() ? '<button class="btn btn--sm btn--primary" data-q="' + esc(x.partner_id) + '">Write</button>' : '']; }
    body.innerHTML = '<div class="fo-note" style="margin-bottom:14px"><b>Follow-up engine:</b> after each email with no reply, a follow-up comes due after ' + g.sequence[0] + ' days, then a last one after ' + g.sequence[1] + ' more days; then it stops. A reply, a meeting or “not a fit” stops it at once. ' +
      'Each email is written for you and sent by your tap, one address at a time (' + left + ' of ' + g.sends_per_day + ' left today). Nothing is sent on its own: unasked automatic email is treated as spam and can get your AP Villas Gmail blocked.</div>' +
      (canEdit() ? '<div class="fo-toolbar"><button class="btn" id="q-replies">Check Gmail for replies</button><span class="fo-hint">Reads your inbox for mail from contacted partners and records each reply.</span></div>' : '') +
      '<div class="fo-grid fo-grid--kpi">' + kpi('Follow-ups due', String(fus.length)) + kpi('First proposals ready', String(first.length), 'prospects with a checked email') + kpi('Sent today', String(g.sends_today), 'of ' + g.sends_per_day) + '</div>' +
      card('Follow-ups due today', '', table(['Partner', 'To', 'Email', ''], fus.map(row), 'No follow-ups due today.')) +
      '<div style="margin-top:14px"></div>' + card('Ready for a first proposal', '“To contact” first, then prospects', table(['Partner', 'To', 'Email', ''], first.slice(0, 40).map(row), 'No prospects with a checked email. Use Check contacts or Find people in B2B partners.'));
    $$('[data-open-p]', body).forEach(function (b) { b.onclick = function () { partnerCard(body, b.dataset.openP); }; });
    $$('[data-q]', body).forEach(function (b) { b.onclick = function () { var x = q.filter(function (y) { return y.partner_id === b.dataset.q; })[0], p = g.partners.filter(function (y) { return y.partner_id === x.partner_id; })[0]; proposal(body, p, x.kind === 'follow_up' ? { n: x.n, last: x.last_sent } : null, drawQueue); }; });
    if ($('#q-replies')) $('#q-replies').onclick = function () {
      var btn = this; btn.disabled = true;
      U.api('f.growth.replies', {}).then(function (j) { btn.disabled = false; if (!j.ok) return toast(serverMissing(j.error) ? 'The server update is not installed yet.' : j.error, true); toast(j.result.replies + ' repl' + (j.result.replies === 1 ? 'y' : 'ies') + ' found in ' + j.result.checked + ' partner inboxes checked'); queue(body); });
    };
  }

  // ------------------------------------------------------------ record book (all partners) ------------------------------------------------------------
  function book(body) {
    body.innerHTML = loading('Opening the record book…');
    getGrowth().then(function (g) {
      var name = {}; g.partners.forEach(function (p) { name[p.partner_id] = p.org; });
      var all = []; g.partners.forEach(function (p) { history(g, p.partner_id).forEach(function (x) { all.push(Object.assign({ org: p.org, id: p.partner_id }, x)); }); });
      all.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
      var st = {}; g.partners.forEach(function (p) { st[p.stage] = (st[p.stage] || 0) + 1; });
      var due = g.partners.filter(function (p) { return p.next_date && p.next_date <= M.addDays(today(), 7) && ['not_a_fit', 'do_not_contact'].indexOf(p.stage) < 0; }).sort(function (a, b) { return a.next_date < b.next_date ? -1 : 1; });
      body.innerHTML = '<div class="fo-grid fo-grid--kpi">' + STAGES.slice(0, 6).map(function (s) { return kpi(s[1], String(st[s[0]] || 0)); }).join('') + '</div>' +
        '<div style="margin-top:14px"></div>' + card('Next steps in the coming 7 days', '', table(['Partner', 'Next step', 'Date'], due.map(function (p) { return ['<button class="fo-linkbtn" data-open-p="' + esc(p.partner_id) + '">' + esc(p.org) + '</button>', esc(p.next_step), esc(dm(p.next_date)) + (p.next_date < today() ? ' ' + badge('overdue', 'warn') : '')]; }), 'Nothing planned for the next 7 days.')) +
        '<div style="margin-top:14px"></div>' + card('Every contact, newest first', all.length + ' entries', table(['When', 'Partner', 'What', 'Details', 'Next'], all.slice(0, 300).map(function (x) { return [esc(dmy(x.at)), '<button class="fo-linkbtn" data-open-p="' + esc(x.id) + '">' + esc(x.org) + '</button>', esc(x.kind), esc(x.text), esc(x.next)]; }), 'Nothing recorded yet. Open a partner to log a call, WhatsApp or meeting.'), '<button class="btn btn--sm" id="bk-csv">CSV</button>');
      $('#bk-csv').onclick = function () { U.csvDownload('ap-villas-partner-record-book', ['When', 'Partner', 'What', 'Details', 'Next', 'By'], all.map(function (x) { return [x.at, x.org, x.kind, x.text, x.next, x.by]; })); };
      $$('[data-open-p]', body).forEach(function (b) { b.onclick = function () { partnerCard(body, b.dataset.openP); }; });
    }).catch(function (e) { body.innerHTML = setupCard(e.message); });
  }

  // ------------------------------------------------------------ growth plan ------------------------------------------------------------
  // Research checked 21 Dec 2026. Each line keeps its source; news figures are marked as reported, never as fact.
  var RESEARCH = [
    ['Demand', 'Ujjain visits: 5.28 crore (2023), 7.23 crore (2024), 8.14 crore (2025); the most visited place in MP each year (MP Tourism data, reported by Free Press Journal).', 'https://www.freepressjournal.in/bhopal/world-tourism-day-2026-mp-tourist-visits-nearly-double-in-three-years-ujjain-leads'],
    ['Demand', 'Mahakaleshwar: about 1.5 crore a year before Mahakal Lok (Oct 2022); 5.5 crore devotees 1 Jan–15 Dec 2025; 1.5–2 lakh on a normal day (temple committee, reported by Swarajya).', 'https://swarajyamag.com/culture/four-years-after-mahakal-corridor-ujjain-builds-for-the-crowds-it-drew'],
    ['Demand', 'Shravan 2026: about 1.53 crore devotees, against about 72 lakh in Shravan 2025 (reported by Dainik Jagran MP-CG).', 'https://english.dainikjagranmpcg.com/states/madhya-pradesh/mahakal-temple-records-153-crore-devotees-during-shravan-2026/article-28045'],
    ['Demand', 'Simhastha 2028: dates differ by source (27 Mar–27 May 2028 per the CM; 9 Apr–8 May per The Week). Estimates range from 4 to 40 crore visitors. Plan rates and B2B blocks for spring 2028 once dates are notified.', 'https://www.deccanchronicle.com/nation/madhya-pradesh-40-crore-devotees-expected-to-turn-up-in-simhastha-kumbh-mela-2028-infrastructure-being-developed-at-a-cost-of-rs-25000-crore-cm-yadav-1966718'],
    ['Access', 'Indore airport is 53 km away (flights to Delhi, Mumbai, Pune, Jaipur, Hyderabad); Ahmedabad 402 km, Bhopal 183 km by road (Ujjain district site).', 'https://ujjain.nic.in/how-to-reach/'],
    ['B2B', 'MP Travel Mart: hotels and tourism businesses exhibit; domestic and foreign tour operators come as buyers; two days of B2B meetings. 2026 registration is open.', 'https://www.mptourism.com/madhyapradeshtravelmart/'],
    ['B2B', 'MP Tourism homestay / B&B / farm-stay scheme: listing and promotion by MPTB and support for brochures and travel-mart costs (secondary summary; check eligibility on MPOnline, the 41-guest villa may sit outside homestay limits).', 'https://www.govtschemes.in/madhya-pradesh-tourism-homestay-scheme'],
    ['B2B', 'IRCTC sells Jyotirlinga packages with an Ujjain category: tour operators who already sell Ujjain are the natural first partners.', 'https://www.irctctourism.com/jyotirlinga-tour-package/'],
    ['Costs', 'Booking.com charges commission on the whole stay value, commonly reported around 15% (10–25% by market; not an official rate card). No official MakeMyTrip/Goibibo rate was found.', 'https://www.guesty.com/blog/how-much-does-booking-com-charge-hosts/'],
    ['Costs', 'GST on rooms up to ₹7,500 a night is 5% (without input credit) from 22 Sep 2025: corporate guests will ask for a GST invoice.', 'https://www.deccanherald.com/business/gst-bonanza-hotel-rooms-up-to-rs-7500-tariff-to-become-cheaper-drive-tourism-3711814'],
    ['Digital', 'Google free booking links show your own site and rate in hotel search at no click cost; ranking is by usefulness, not bids.', 'https://support.google.com/hotelprices/answer/10472393?hl=en'],
    ['Digital', 'Google\'s 2026 hotel Business Profile playbook: complete profiles get about 7x more clicks; 65% of people prefer businesses that answer reviews; post weekly; review QR codes recommended.', 'https://services.google.com/fh/files/helpcenter/hotels_gbp_best_practices_playbook_2026.pdf'],
    ['Rules', 'WhatsApp: business-started messages need the person\'s opt-in naming AP Villas, and an easy opt-out.', 'https://developers.facebook.com/docs/whatsapp/overview/getting-opt-in'],
    ['Rules', 'Email: India has no email-specific anti-spam law, but under the DPDP Act an email address is personal data; the DPDP Rules (14 Nov 2025) phase in consent duties over 18 months.', 'https://pib.gov.in/PressReleasePage.aspx?PRID=2190655'],
    ['Rules', 'Gmail: every sender must keep spam complaints under 0.3% (aim under 0.1%); bulk senders need one-click unsubscribe. One-to-one emails with an opt-out keep the AP Villas account safe.', 'https://support.google.com/mail/answer/81126'],
  ];
  function plan(body) {
    var up = I ? I.allEvents(S.data.events).filter(function (e) { return e.start >= today() && e.start <= M.addDays(today(), 120); }).slice(0, 8) : [];
    var g = S.growth, r = U.currentRange(), list = ledger(r), direct = list.filter(function (b) { return M.isDirect(b.channel, S.data.channels); }).length;
    var com = 0, unk = 0; list.forEach(function (b) { var c = M.commissionOf(b, S.data.channels); com += c.amount; if (c.basis === 'unknown') unk++; });
    var nP = g ? g.partners.length : null, nC = g ? g.partners.filter(function (p) { return ['contacted', 'replied', 'meeting', 'partner'].indexOf(p.stage) >= 0; }).length : null, nWon = g ? g.partners.filter(function (p) { return p.stage === 'partner'; }).length : null;
    var analysis = [
      ['Demand is not the problem', 'Ujjain drew about 8 crore visits in 2025 and the temple 1.5–2 lakh people a day. With 5 villas, growth comes from capturing a bigger share and a higher rate on peak days, not from creating demand.'],
      ['Commission is the leak', list.length ? 'In the selected date range ' + pc(direct / list.length, 0) + ' of bookings were direct and OTAs took ' + inr(com) + (unk ? ' plus ' + unk + ' booking(s) at a commission rate not yet set in Settings' : ' (recorded or from your Settings rates)') + '. Each booking moved to WhatsApp, Google free links or a B2B partner keeps that money.' : 'No bookings in the selected date range yet; the scorecard fills as bookings come in.'],
      ['Groups are the edge', 'Whole villas for families and yatra groups (up to 41 in one villa, 67 across all five) fit buyers who move groups: tour operators selling Ujjain packages, yatra organisers and corporates sending teams.'],
      ['Peaks are predictable', 'Shravan, Mahashivratri, New Year and Simhastha 2028 move demand far more than ads do. Partners and campaigns should be lined up 3–6 weeks before each one.'],
      ['Trust and rules decide reach', 'Google reviews and a complete Business Profile drive local clicks; WhatsApp and email need opt-in or one-to-one outreach with an opt-out, so the engines here stay personal and capped.'],
    ];
    var steps = [
      ['1', 'Google Business Profile + free booking links', 'Complete both villas\' profiles, weekly posts (Campaign starter writes them), review QR card in each villa; ask Google Hotel Center about free booking links.', 'you', 'Website clicks from Google, reviews'],
      ['2', 'B2B: tour operators who already sell Ujjain', 'Add the starter list, find people, send 3–5 personal proposals a day, follow-ups from the Outreach queue. Target: first 3 partners before Mahashivratri.', 'here', nP == null ? 'Partners won' : nWon + ' won · ' + nC + ' contacted of ' + nP],
      ['3', 'Corporate & institution stays', 'Write your corporate terms (GST invoice, billing) in Proposal settings, then approach IIM Indore, universities and industry bodies in the list.', 'here', 'Corporate bookings'],
      ['4', 'MP Tourism channels', 'Use your MP Tourism registration: ask about MPTB listing and promotion support, and register for MP Travel Mart 2026 to meet tour-operator buyers.', 'you', 'Buyer meetings'],
      ['5', 'Peak-date campaigns', up.length ? 'Start 3 weeks before: ' + up.slice(0, 4).map(function (e) { return e.name + ' (' + dm(e.start) + ')'; }).join(', ') + '. Build kits in Campaign starter; paid ads only with your cap.' : 'Build kits in Campaign starter 3 weeks before each festival.', 'your decision', 'Enquiries per campaign'],
      ['6', 'Search content that books stays', 'Search keywords shows real queries; stay searches in positions 4–20 become blog topics in SEO & marketing.', 'here', 'Stay-search clicks'],
      ['7', 'Past guests, with opt-in', 'Ask guests at check-out if they want festival updates on WhatsApp; message only those who say yes.', 'you', 'Repeat guests'],
      ['8', 'Simhastha 2028 readiness', 'Once dates are notified, agree B2B blocks and rates with partners 9–12 months ahead.', 'your decision', 'Nights pre-sold'],
    ];
    var who = { you: 'gold', here: '', 'your decision': 'warn' };
    body.innerHTML = '<div class="fo-note" style="margin-bottom:14px"><b>How this plan was made:</b> research first (sources below, checked 21 Dec 2026), then what it means for AP Villas using your own ledger, then the steps, each with where it is done and what to measure.</div>' +
      card('1 · Analysis', 'what the research means for AP Villas', '<ul style="line-height:1.7;padding-left:18px">' + analysis.map(function (a) { return '<li><b>' + esc(a[0]) + ':</b> ' + esc(a[1]) + '</li>'; }).join('') + '</ul>') +
      '<div style="margin-top:14px"></div>' + card('2 · Plan', 'in order of payoff for effort', table(['#', 'Step', 'How', 'Who', 'Measure'], steps.map(function (x) { return [x[0], '<b>' + esc(x[1]) + '</b>', '<small>' + esc(x[2]) + '</small>', badge(x[3], who[x[3]]), '<small>' + esc(x[4]) + '</small>']; }), '')) +
      '<div style="margin-top:14px"></div>' + card('3 · Research', RESEARCH.length + ' facts with sources', table(['Area', 'Finding', 'Source'], RESEARCH.map(function (x) { return [esc(x[0]), '<small>' + esc(x[1]) + '</small>', ext(x[2], 'source')]; }), '') +
        '<p class="fo-hint">Not found from any reliable source: where Ujjain visitors come from by state, official OTA commission rates in India, typical travel-agent commission. Those numbers are left out rather than guessed.</p>');
  }

  U.VIEWS.growth = viewGrowth;
  U.growthKeywords = keywords;
})();
