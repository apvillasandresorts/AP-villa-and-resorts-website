/**
 * AP Villas Founder OS · Booking Management → Projected calendar and AI price setter (engine: founder/revenue-engine.js).
 * Projected calendar: a plan only. It reads bookings, villas, suites and blocks and shows where every upcoming stay could sleep
 * so nothing is overbooked. It never saves anything; "Do this move" opens the normal Move sheet, where you confirm.
 * AI price setter: the price to ask per villa or suite and night, what each OTA must show so every channel pays out the same,
 * prices by guest count, and the fee maths per OTA; AP Brain explains on request. Nothing is sent to any OTA from here.
 */
(function () {
  'use strict';
  var U = window.FoUI; if (!U) return;
  var S = U.S, M = U.M, R = window.FoRevenue, esc = U.esc, $ = U.$, $$ = U.$$, inr = U.inr, dm = U.dm, dmy = U.dmy, toast = U.toast, num = M.num;
  var FACTS = null, factsErr = '';
  var CH = ['booking', 'airbnb', 'mmt'], SHORT = { booking: 'Booking.com', airbnb: 'Airbnb', mmt: 'MMT / Goibibo' };
  var st = { pjMonth: '', psPlace: '', psDays: 30, psFloor: (function () { try { return localStorage.getItem('fo_ps_floor') || 'published'; } catch (e) { return 'published'; } })() };

  /** Business facts are the public file the website is built from (founder/business-facts.json, a copy of content/business-facts.json); fetched once. */
  function facts() {
    if (FACTS) return Promise.resolve(FACTS);
    return fetch('business-facts.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) { FACTS = j; return j; }).catch(function (e) { factsErr = 'Could not read business facts (' + e.message + '); suite sizes come from Founder OS only.'; FACTS = { villas: [] }; return FACTS; });
  }
  function guestsOf(b) { return num(b.adults) + num(b.children); }
  function placeLabel(p, key) { var x = p.byKey[key]; return x ? (x.unit ? x.villa + ' · ' + x.short : x.villa) : key; }
  function canEdit() { return S.user && S.user.role !== 'viewer'; }
  function projection(fx) { return R.project(S.data, { today: U.today(), unitsOf: U.unitsOf, facts: fx, unitWord: U.unitWord }); }
  function card(title, sub, body, tools) { return '<div class="fo-card"><h3>' + esc(title) + (sub ? ' <small>' + esc(sub) + '</small>' : '') + (tools ? '<span class="fo-card__tools">' + tools + '</span>' : '') + '</h3>' + body + '</div>'; }
  var ACT = { keep: ['Stays put', ''], allot: ['Allot', 'fo-badge--gold'], move: ['Move', 'fo-badge--warn'], split: ['Split stay', 'fo-badge--warn'], unplaced: ['Needs a decision', 'fo-badge--bad'] };

  // ------------------------------------------------------------------ projected calendar ------------------------------------------------------------------
  function viewProjected(body) {
    body.innerHTML = '<div class="fo-empty">Planning every upcoming stay…</div>';
    facts().then(function (fx) { renderProjected(body, projection(fx)); }).catch(function (e) { body.innerHTML = '<div class="fo-empty">Could not build the plan: ' + esc(e.message) + '</div>'; });
  }
  function renderProjected(body, P) {
    var t = U.today(), s = P.summary;
    if (!st.pjMonth) st.pjMonth = t.slice(0, 7);
    var first = st.pjMonth + '-01', lastD = M.addDays(M.addDays(first, 32).slice(0, 7) + '-01', -1), n = M.days(first, lastD), grid = P.nights(first, n);
    var label = new Date(first + 'T00:00:00Z').toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    var stat = function (v, l, cls) { return '<div class="pj-stat' + (cls ? ' ' + cls : '') + '"><b>' + v + '</b><span>' + esc(l) + '</span></div>'; };
    var head = '<div class="fo-note pj-note"><b>A plan only.</b> It shows where every upcoming stay can sleep with no overbooking. Your bookings and the real calendar do not change; to act on a line, tap <b>Do this move</b> and confirm in the normal Move sheet.' + (factsErr ? '<br><span class="fo-hint">' + esc(factsErr) + '</span>' : '') + '</div>' +
      '<div class="pj-stats">' + stat(s.stays, 'upcoming stays') + stat(s.keep - s.warnings, 'stay where they are') + stat(s.allot, 'to allot a suite or unit', s.allot ? 'is-gold' : '') + stat(s.move + s.split, 'to move', s.move + s.split ? 'is-warn' : '') + stat(s.unplaced, 'need a decision', s.unplaced ? 'is-bad' : '') + '</div>';
    var moves = P.moves.map(function (m) {
      var b = m.booking, a = ACT[m.warning ? 'keep' : m.action], one = m.to.length === 1 && (m.action === 'move' || m.action === 'allot');
      var to = m.action === 'split' ? m.segments.map(function (x) { return placeLabel(P, x.key) + ' (' + dm(x.from) + ' → ' + dm(x.to) + ')'; }).join(', then ') : m.to.map(function (k) { return placeLabel(P, k); }).join(' + ');
      return '<div class="pj-mv"><div class="pj-mv__who"><span class="fo-badge ' + (m.warning ? 'fo-badge--warn' : a[1]) + '">' + esc(m.warning ? 'Too small' : a[0]) + '</span> <button class="fo-linkbtn" data-open="' + esc(b.booking_id) + '"><b>' + esc(b.guest_name || 'Guest') + '</b></button> <span class="fo-hint">' + dm(b.checkin) + ' → ' + dm(b.checkout) + (guestsOf(b) ? ' · ' + guestsOf(b) + ' guests' : '') + '</span></div>' +
        '<div class="pj-mv__path">' + (m.from ? esc(placeLabel(P, m.from)) : '<i>not allotted</i>') + (m.to.length && !m.warning ? ' <span aria-hidden="true">→</span> <b>' + esc(to) + '</b>' : '') + '</div>' +
        '<div class="fo-hint">' + esc(m.reason) + '</div>' +
        (one && canEdit() ? '<button class="btn btn--sm btn--primary" data-do="' + esc(b.booking_id) + '">Do this move</button>' : m.action === 'split' ? '<div class="fo-hint">Two places one after the other: agree the change with the guest, then record each part (for example two bookings).</div>' : m.to.length > 1 ? '<div class="fo-hint">One group in ' + m.to.length + ' suites at once: a booking holds one suite, so allot the biggest with Move and add a second booking or a block for the other so it is not sold.</div>' : '') + '</div>';
    }).join('');
    var movesCard = card('Moves the plan suggests', P.moves.length ? P.moves.length + '' : 'none', P.moves.length ? moves : '<div class="fo-empty">Every upcoming stay already fits where it is. 🙏</div>');
    // grid: one row per place; header row per villa with free / total
    var lastPid = '', rows = '';
    var byPid = {}; grid.rows.forEach(function (r) { (byPid[r.place.pid] = byPid[r.place.pid] || []).push(r); });
    Object.keys(byPid).forEach(function (pid) {
      var list = byPid[pid], pl0 = list[0].place; if (!pl0.target && !list.some(function (r) { return r.cells.some(Boolean); })) return;
      if (list.length > 1 || pl0.unit) rows += '<tr class="grp"><th class="villa">' + esc(pl0.villa) + '<small>' + list.length + ' ' + (U.unitWord(pid) === 'suite' ? 'suites' : 'units') + ' · free to sell</small></th>' + grid.dates.map(function (d) {
        var f = P.freeOn(d)[pid]; return '<td class="' + (d === t ? 'today ' : '') + '"><small>' + (f ? f.free + '/' + f.total : '') + '</small></td>'; }).join('') + '</tr>';
      list.forEach(function (r) {
        var p = r.place, sub = list.length > 1 || p.unit;
        rows += '<tr class="' + (sub ? 'sub' : '') + '"><th class="villa">' + esc(sub ? p.label : p.villa) + '<small>' + (p.sleeps ? 'sleeps ' + p.sleeps : 'size not set') + '</small></th>' + r.cells.map(function (c, i) {
          var d = grid.dates[i], cls = d === t ? 'today ' : '';
          if (!c) return '<td class="' + cls + '"></td>';
          if (c.blocked) return '<td class="' + cls + 'blk"></td>';
          var b = (P.plan[c.id] || {}).booking || {}, act = c.action;
          return '<td class="' + cls + 'bk pj-' + act + (M.isDirect(b.channel, S.data.channels) ? '' : ' ota') + (c.start ? ' in' : '') + (c.end ? ' out' : '') + '" data-id="' + esc(c.id) + '" title="' + esc((b.guest_name || 'Guest') + ' · ' + b.checkin + ' → ' + b.checkout + ' · ' + ACT[act][0]) + '">' + (c.start || i === 0 ? '<span class="lbl">' + esc((b.guest_name || 'Guest').split(' ')[0]) + '</span>' : '') + '</td>';
        }).join('') + '</tr>';
      });
    });
    var gaps = P.gaps(t, 45);
    var gapCard = gaps.length ? card('Gap nights in the next 45 days', gaps.length + '', '<p class="fo-hint">A single free night with a stay on both sides is hard to sell. The AI price setter lowers these by 10%; you could also allow 1-night stays on them.</p><div class="pj-gaps">' + gaps.slice(0, 24).map(function (g) { return '<span class="fo-badge fo-badge--muted">' + esc(g.label) + ' · ' + dm(g.date) + '</span>'; }).join(' ') + '</div>') : '';
    body.innerHTML = head + movesCard +
      '<div class="fo-toolbar" style="margin-top:14px"><button class="btn" id="pj-prev" aria-label="Previous month">‹</button><b style="min-width:150px;text-align:center">' + esc(label) + '</b><button class="btn" id="pj-next" aria-label="Next month">›</button><button class="btn btn--sm" id="pj-today">This month</button>' +
      '<span class="fo-hint">Projected · <span class="fo-badge">stays put</span> <span class="fo-badge pj-key-move">moved here</span> <span class="fo-badge pj-key-allot">allotted here</span> <span class="fo-badge pj-key-split">split</span> ▨ blocked</span></div>' +
      '<div class="fo-cal pj-cal"><table><thead><tr><th class="villa">Projected <small>top rows: free to sell</small></th>' + grid.dates.map(function (d) { var w = new Date(d + 'T00:00:00Z').getUTCDay(); return '<th class="' + (w === 5 || w === 6 ? 'we' : '') + (d === t ? ' today' : '') + '">' + Number(d.slice(8)) + '<br><small>' + 'SMTWTFS'[w] + '</small></th>'; }).join('') + '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
      (P.unplaced.length ? '<div class="fo-note" style="margin-top:12px;border-color:#E2C27A"><b>' + P.unplaced.length + ' stay' + (P.unplaced.length > 1 ? 's have' : ' has') + ' no free place</b> big enough for every night. Options: ask the guest about a split stay or nearby dates, add extra mattresses where allowed, or cancel and refund one booking.</div>' : '') +
      gapCard + '<p class="fo-hint">Rules: a stay keeps its place when it is free and big enough (the earliest booking keeps it); others go to the smallest free place that sleeps the group, in the same villa first, so big suites stay free for big groups; a group bigger than one suite gets suites together; then a split stay. Sizes come from business facts and Founder OS.</p>';
    function shift(k) { var d = new Date(st.pjMonth + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + k); st.pjMonth = d.toISOString().slice(0, 7); renderProjected(body, P); }
    $('#pj-prev', body).onclick = function () { shift(-1); }; $('#pj-next', body).onclick = function () { shift(1); }; $('#pj-today', body).onclick = function () { st.pjMonth = t.slice(0, 7); renderProjected(body, P); };
    $$('[data-open]', body).forEach(function (x) { x.onclick = function () { U.openBooking(x.dataset.open); }; });
    $$('td[data-id]', body).forEach(function (x) { x.onclick = function () { U.openBooking(x.dataset.id); }; });
    $$('[data-do]', body).forEach(function (x) { x.onclick = function () {
      var b = S.data.bookings.filter(function (y) { return y.booking_id === x.dataset.do; })[0], m = P.plan[x.dataset.do]; if (!b) return;
      U.moveSheet(b);
      // mark the place the plan suggests inside the normal Move sheet (you still pick it and confirm there)
      var pl = m && m.to[0] && P.byKey[m.to[0]], sheets = $$('.fo-drawer'), d = sheets[sheets.length - 1];
      var btn = pl && d && $$('[data-pid]', d).filter(function (e) { return e.dataset.pid === pl.pid && e.dataset.u === pl.unit; })[0];
      if (btn) { btn.classList.add('pj-suggest'); var sm = btn.querySelector('small'); if (sm) sm.textContent = 'suggested · ' + sm.textContent; btn.scrollIntoView({ block: 'center' }); }
    }; });
    var wrap = $('.pj-cal', body), now = $('.pj-cal td.today', body); if (wrap && now && wrap.scrollWidth > wrap.clientWidth) wrap.scrollLeft = Math.max(0, now.offsetLeft - (window.innerWidth < 600 ? 120 : 190));
  }

  // ------------------------------------------------------------------ AI price setter ------------------------------------------------------------------
  function viewPrices(body) {
    body.innerHTML = '<div class="fo-empty">Working out prices for every villa and suite…</div>';
    facts().then(function (fx) {
      setTimeout(function () {   // let the message paint: the desk model takes a moment on a phone
        try { renderPrices(body, fx); } catch (e) { body.innerHTML = '<div class="fo-empty">Could not work out prices: ' + esc(e.message) + '</div>'; if (window.console) console.error(e); }
      }, 30);
    });
  }
  function renderPrices(body, fx) {
    var P = projection(fx), r = R.priceSetter(S.data, { desk: window.FoDesk, metrics: M, facts: fx, unitsOf: U.unitsOf, today: U.today(), days: st.psDays, floor: st.psFloor, proj: P });
    var keys = []; r.rows.forEach(function (x) { if (keys.indexOf(x.key) < 0) keys.push(x.key); });
    if (!st.psPlace || keys.indexOf(st.psPlace) < 0) st.psPlace = keys[0] || '';
    var rows = r.rows.filter(function (x) { return x.key === st.psPlace; }), sample = rows[0];
    var unsold = r.rows.filter(function (x) { return !x.booked; });
    // money the full fee model protects: per OTA, the desk rule's shortfall over every unsold night shown
    var prot = CH.map(function (ch) { var sum = unsold.reduce(function (s, x) { return s + Math.max(0, x.ota[ch] ? x.ota[ch].short : 0); }, 0); return [ch, sum]; });
    var flags = r.flags.length ? '<div class="fo-note" style="border-color:#E2C27A;margin-bottom:14px"><b>Check these fee settings</b><ul style="margin:6px 0 0;padding-left:18px">' + r.flags.map(function (f) { return '<li>' + esc(f.text) + '</li>'; }).join('') + '</ul><a href="#/channels">Channel Manager → Earnings &amp; fees →</a></div>' : '';
    var controls = '<div class="fo-toolbar ps-tools"><label class="fo-hint">Villa or suite ' + U.sel('ps-place', keys.map(function (k) { var x = P.byKey[k]; return [k, x.unit ? x.villa + ' · ' + x.short : x.villa]; }), st.psPlace) + '</label>' +
      '<label class="fo-hint">Nights ' + U.sel('ps-days', [[14, '14'], [30, '30'], [60, '60']], st.psDays) + '</label>' +
      '<div class="fo-seg ps-floor" role="group" aria-label="Lowest price"><button type="button" class="fo-seg__btn' + (st.psFloor === 'published' ? ' is-on' : '') + '" data-floor="published"><b>Never below published</b><small>from-price in business facts</small></button><button type="button" class="fo-seg__btn' + (st.psFloor === 'market' ? ' is-on' : '') + '" data-floor="market"><b>Follow the market</b><small>your 26 Oct fill rule</small></button></div></div>';
    var summary = sample ? '<div class="pj-stats">' + [
      ['From-price', sample.suite ? inr(sample.suite.from) + ' · ' + sample.suite.regular + ' guests' : inr((R.factsFor(fx, S.data.properties)[sample.pid] || {}).from || num((S.data.properties.filter(function (p) { return p.property_id === sample.pid; })[0] || {}).from_rate) || null)],
      ['Avg you keep', inr(avg(rows.filter(function (x) { return !x.booked; }).map(function (x) { return x.net; })))],
      ['Unsold nights', rows.filter(function (x) { return !x.booked; }).length + ' of ' + rows.length],
      ['Price model', sample.desk ? 'Market (desk)' : 'Calendar only'],
    ].map(function (k) { return '<div class="pj-stat"><b>' + esc(k[1]) + '</b><span>' + esc(k[0]) + '</span></div>'; }).join('') + '</div>' : '';
    var table = '<div class="fo-tablewrap"><table class="fo-table ps-table"><thead><tr><th>Night</th><th class="num">You keep</th><th class="num">Direct</th><th class="num">OTA prices</th><th class="num">Chance</th></tr></thead><tbody>' +
      rows.map(function (x, i) {
        var w = new Date(x.date + 'T00:00:00Z').getUTCDay(), top = x.steps.slice(1).map(function (s) { return s.label; }).join('; ');
        return '<tr data-i="' + i + '" class="' + (x.booked ? 'ps-booked' : '') + '"><td><b>' + dm(x.date) + '</b> <small class="fo-hint">' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][w] + '</small>' + (x.booked ? ' <span class="fo-badge fo-badge--muted">booked</span>' : '') + (x.gap ? ' <span class="fo-badge fo-badge--gold">gap</span>' : '') + (top ? '<br><small class="fo-hint">' + esc(top) + '</small>' : '') + '</td>' +
          '<td class="num"><b>' + inr(x.net) + '</b></td><td class="num">' + inr(x.direct) + '</td><td class="num ps-otas">' + CH.map(function (ch) { var o = x.ota[ch]; return o ? '<span><small>' + esc(SHORT[ch].split(' ')[0]) + '</small> ' + inr(o.price) + '</span>' : ''; }).join('') + '</td>' +
          '<td class="num">' + (x.chance != null ? x.chance + '%' : '<span class="fo-hint">—</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    var guestCard = sample && sample.suite ? card('Price by guests', sample.label + ' · first night shown', '<div class="fo-tablewrap"><table class="fo-table"><thead><tr><th>Guests</th><th class="num">You keep</th>' + CH.map(function (ch) { return '<th class="num">' + esc(SHORT[ch]) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      sample.guests.map(function (g) { return '<tr><td>' + g.g + (g.g === sample.suite.regular ? ' <small class="fo-hint">regular beds</small>' : g.g === sample.suite.max ? ' <small class="fo-hint">with extra mattresses</small>' : '') + '</td><td class="num">' + inr(g.price) + '</td>' + CH.map(function (ch) { var o = sample.ota[ch]; return '<td class="num">' + (o ? inr(R.otaPrice(M, earnFor(ch), g.price, sample.date, num((S.data.channel_manager.settings[ch] || {}).markup), 50).price) : '—') + '</td>'; }).join('') + '</tr>'; }).join('') +
      '</tbody></table></div><p class="fo-hint">' + esc(sample.suite.source) + '. Each guest above the regular beds adds about ' + inr(sample.suite.extra) + ' at the published price (Claude\'s reading of the range), scaled with the market.</p>') : '';
    var protCard = card('Money the full fee model protects', 'next ' + st.psDays + ' nights, every unsold villa or suite', '<p>The Pricing Desk sets OTA prices from commission only. With GST on commission and TDS taken out too, those prices would pay out less:</p><div class="pj-stats">' + prot.map(function (p) { return '<div class="pj-stat"><b>' + inr(p[1]) + '</b><span>' + esc(SHORT[p[0]]) + '</span></div>'; }).join('') + '</div><p class="fo-hint">Upper bound: it counts every unsold night as if it sold on that OTA. The prices on this page already include the full fees, so each OTA pays out the same "you keep" figure.</p>');
    var E = R.channelEarnings(S.data, { metrics: M, today: U.today() });
    var earnCard = card('Upcoming stays by channel', E.total.stays + ' stays', E.channels.length ? '<div class="fo-tablewrap"><table class="fo-table ps-table"><thead><tr><th>Channel</th><th class="num">Booked</th><th class="num">OTA fees</th><th class="num">You keep</th><th class="num">Collected</th></tr></thead><tbody>' +
      E.channels.concat([Object.assign({ channel: 'Total' }, E.total)]).map(function (c) { var fees = c.commission + c.gst_on_commission + c.withheld; return '<tr' + (c.channel === 'Total' ? ' class="cm-grid__strong"' : '') + '><td><b>' + esc(c.channel) + '</b><br><small class="fo-hint">' + c.stays + ' stays · ' + c.nights + ' nights</small></td><td class="num">' + inr(c.gross) + '</td><td class="num">' + (fees ? inr(fees) + '<br><small class="fo-hint">' + inr(c.commission) + ' + ' + inr(c.gst_on_commission) + ' GST' + (c.withheld ? ' + ' + inr(c.withheld) + ' TDS/TCS' : '') + '</small>' : '₹0') + '</td><td class="num"><b>' + inr(c.keep) + '</b></td><td class="num">' + inr(c.collected) + '</td></tr>'; }).join('') +
      '</tbody></table></div><p class="fo-hint">Commission comes from the amount recorded on the booking, else from Channel Manager → Earnings &amp; fees. OTA guests usually pay the OTA, so "collected" stays low until the payout arrives; compare "you keep" with each payout statement.</p>' : '<div class="fo-empty">No upcoming stays.</div>');
    body.innerHTML = flags + controls + summary + card('Prices to ask', (sample ? sample.label : '') + ' · tap a night for the maths', table, '<button class="btn btn--sm" id="ps-csv">CSV</button><button class="btn btn--sm btn--primary" id="ps-ai">Ask AP Brain</button>') +
      '<div id="ps-ai-out"></div>' + guestCard + '<div class="fo-grid fo-grid--2">' + protCard + earnCard + '</div>' +
      '<p class="fo-hint">How a price is set: the Pricing Desk\'s market price for the night (or the published price × calendar signals for villas not on the desk) is applied to each suite\'s published price, then +4% / +8% when half / three-quarters of your places are taken that night, −10% on a gap night, then your floor. OTA prices are worked back from "you keep" through each OTA\'s commission, 18% GST on it, TDS 0.1%, TCS and room GST (5% up to ₹7,500 a night, 18% above, when your prices include GST). Nothing here changes a price anywhere: set prices in Channel Manager.</p>';
    $('#ps-place', body).onchange = function () { st.psPlace = this.value; renderPrices(body, fx); };
    $('#ps-days', body).onchange = function () { st.psDays = Number(this.value); viewPrices(body); };
    $$('[data-floor]', body).forEach(function (b) { b.onclick = function () { st.psFloor = b.dataset.floor; try { localStorage.setItem('fo_ps_floor', st.psFloor); } catch (e) {} viewPrices(body); }; });
    $$('tr[data-i]', body).forEach(function (tr) { tr.onclick = function () { nightDrawer(rows[Number(tr.dataset.i)]); }; });
    $('#ps-csv', body).onclick = function () { U.csvDownload('prices-' + st.psPlace.replace('|', '-') + '-' + U.today(), ['date', 'villa', 'place', 'you_keep', 'direct'].concat(CH.map(function (c) { return c + '_price'; }), CH.map(function (c) { return c + '_keep'; }), ['chance', 'booked', 'gap']), rows.map(function (x) { return [x.date, x.villa, x.label, x.net, x.direct].concat(CH.map(function (c) { return x.ota[c] ? x.ota[c].price : ''; }), CH.map(function (c) { return x.ota[c] ? x.ota[c].keep : ''; }), [x.chance == null ? '' : x.chance, x.booked ? 'yes' : '', x.gap ? 'yes' : '']); })); };
    $('#ps-ai', body).onclick = function () { askBrain(rows, $('#ps-ai-out', body), this); };
  }
  function avg(a) { return a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : null; }
  function earnFor(ch) { var cm = S.data.channel_manager || {}, s = (cm.settings || {})[ch] || {}; return Object.assign({}, (cm.earn || {})[ch] || {}, M.has(s.commission) ? { commission_pct: num(s.commission) * 100 } : {}); }
  function nightDrawer(x) {
    if (!x) return;
    var p = U.drawer('<div class="fo-drawer__head"><div><h2 class="serif" style="font-size:24px">' + esc(x.label) + ' · ' + dmy(x.date) + '</h2><div class="fo-hint">You keep <b>' + inr(x.net) + '</b> on every channel' + (x.chance != null ? ' · ' + x.chance + '% chance to sell (desk)' : '') + (x.market_median ? ' · market median ' + inr(x.market_median) : '') + (x.booked ? ' · already booked' : '') + '</div></div><button class="fo-iconbtn" data-close aria-label="Close">' + U.icon('x') + '</button></div>' +
      '<h3>How the price was set</h3><table class="fo-table"><tbody>' + x.steps.map(function (s) { return '<tr><td><b>' + esc(s.label) + '</b><br><small class="fo-hint">' + esc(s.basis) + '</small></td><td class="num">' + inr(s.value) + '</td></tr>'; }).join('') + '<tr class="cm-grid__strong"><td>You keep (rounded to ₹50)</td><td class="num">' + inr(x.net) + '</td></tr></tbody></table>' +
      '<h3 style="margin-top:16px">What each OTA must show</h3>' + CH.map(function (ch) {
        var o = x.ota[ch]; if (!o) return ''; var e = o.earn;
        return '<div class="fo-card" style="margin-bottom:10px"><h3>' + esc(SHORT[ch]) + ' <small>' + inr(o.price) + '</small></h3><table class="fo-table"><tbody>' +
          [['Price on ' + SHORT[ch], inr(e.price)], e.discount ? ['− Discounts and promotions (' + e.discount_pct + '%)', '− ' + inr(e.discount)] : null, e.room_gst ? ['− Room GST inside the price', '− ' + inr(e.room_gst)] : null, ['− Commission (' + o.commission_pct + '%)', '− ' + inr(e.commission)], ['− 18% GST on the commission', '− ' + inr(e.gst_on_commission)], e.tcs ? ['− TCS', '− ' + inr(e.tcs)] : null, e.tds ? ['− TDS', '− ' + inr(e.tds)] : null, e.fixed_fee ? ['− Fixed fee', '− ' + inr(e.fixed_fee)] : null, ['You keep', '<b>' + inr(e.keep) + '</b>']]
            .filter(Boolean).map(function (r) { return '<tr><td>' + r[0] + '</td><td class="num">' + r[1] + '</td></tr>'; }).join('') + '</tbody></table>' +
          (o.short > 0 ? '<p class="fo-hint">The Pricing Desk would show ' + inr(o.desk_price) + ', which pays out ' + inr(o.desk_keep) + ': ' + inr(o.short) + ' less.</p>' : '') + '</div>';
      }).join('') + '<p class="fo-hint">Direct guests pay ' + inr(x.direct) + ': ' + Math.round(((window.FoDesk && window.FoDesk.settings(S.data).direct_discount) || 0.05) * 100) + '% under the cheapest OTA, never below what you keep.</p>');
    return p;
  }
  /** AP Brain (free models, same privacy rules as the Brain panel): explain the next week of prices. Its ₹ checks run against this question. */
  function askBrain(rows, out, btn) {
    var wk = rows.slice(0, 7).map(function (x) { return x.date.slice(5) + ' keep ₹' + x.net + (x.chance != null ? ' chance ' + x.chance + '%' : '') + (x.market_median ? ' market ₹' + Math.round(x.market_median) : '') + (x.booked ? ' booked' : '') + (x.gap ? ' gap' : ''); }).join('; ');
    var q = ('AI price setter for ' + (rows[0] ? rows[0].label : '') + ', next 7 nights (price after OTA fees): ' + wk + '. Which nights are priced too low or too high for the market and demand, and what should I change? Keep it short.').slice(0, 1150);
    btn.disabled = true; out.innerHTML = '<div class="fo-card"><div class="fo-hint">AP Brain is reading the market…</div></div>';
    U.api('f.brain.ask', { question: q, history: [], page: 'bookings/prices', web: false }).then(function (j) {
      btn.disabled = false;
      if (!j.ok) { out.innerHTML = '<div class="fo-card"><div class="fo-hint">' + esc(j.error || 'AP Brain could not answer.') + '</div></div>'; return; }
      out.innerHTML = card('AP Brain on these prices', (j.provider || '') + (j.model ? ' · ' + j.model : ''), '<div class="fo-brain ps-brain">' + md(j.answer || '') + '</div>' + (j.unverified && j.unverified.length ? '<p class="fo-hint">Figures not found in your data: ' + esc(j.unverified.join(', ')) + '</p>' : '') + '<p class="fo-hint">Advice only. To change a price, use Channel Manager; nothing was sent to any OTA.</p>');
    }).catch(function (e) { btn.disabled = false; out.innerHTML = '<div class="fo-card"><div class="fo-hint">' + esc(e.message) + '</div></div>'; });
  }
  function md(t) {
    var lines = esc(String(t).replace(/^ACTIONS:.*$/m, '')).split('\n'), o = [], list = false;
    lines.forEach(function (l) {
      var b = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
      if (b) { if (!list) { o.push('<ul>'); list = true; } o.push('<li>' + b[1] + '</li>'); return; }
      if (list) { o.push('</ul>'); list = false; }
      if (l.trim()) o.push('<p>' + l.replace(/^#+\s*/, '') + '</p>');
    });
    if (list) o.push('</ul>');
    return o.join('').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  }

  U.bookingsExtra.projected = { label: 'Projected calendar', view: viewProjected };
  U.bookingsExtra.prices = { label: 'AI price setter', view: viewPrices };
})();
