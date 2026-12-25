/**
 * AP Villas Founder OS · Revenue engine (pure functions, no DOM; tests in tests/founder/revenue-engine.test.mjs).
 *
 * 1. Projected inventory calendar (project): a plan of where every upcoming stay sleeps. It NEVER writes anything: the real
 *    calendar and bookings stay exactly as they are. Rules (from how good PMS tools assign rooms):
 *      a. keep every stay where it is when its place is free, not blocked and big enough (earliest booking keeps its place);
 *      b. stays that clash, are too big or have no suite/unit yet get the best free place: the same villa first, then the
 *         smallest place that sleeps the group (big suites stay free for big groups), then any villa;
 *      c. a group bigger than any one suite gets two or more free suites of the same villa;
 *      d. if no single place is free for all nights, try a split stay (one change of place); otherwise "needs a decision".
 * 2. AI price setter (priceSetter): one net price per villa or suite and night from the Pricing Desk market model, an owner floor,
 *    own portfolio occupancy and gap nights; prices by guest count from business facts; each OTA's price from its FULL fee model
 *    (commission + GST on commission + TCS + TDS + room GST slab), so every channel pays out the same net.
 * 3. Channel earnings (channelEarnings): future stays per channel with gross, commission, taxes withheld, expected payout, collected.
 *
 * Facts: property prices and suite sizes come from content/business-facts.json (passed in as `facts`) and the Founder OS data.
 * Nothing here invents a price: every figure says where it came from.
 */
var FoRevenue = (function () {
  'use strict';
  var DAY = 86400000;
  function t(d) { return Date.parse(String(d).slice(0, 10) + 'T00:00:00Z'); }
  function iso(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function add(d, n) { return iso(t(d) + n * DAY); }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[₹,\s%]/g, '')); return isFinite(n) ? n : 0; }
  function has(v) { var s = String(v == null ? '' : v).replace(/[₹,\s%]/g, ''); return s !== '' && isFinite(Number(s)); }
  function live(b) { return ['confirmed', 'tentative'].indexOf(b.status) >= 0; }
  function guestsOf(b) { return num(b.adults) + num(b.children); }
  function overlaps(a1, a2, b1, b2) { return a1 < b2 && b1 < a2; }
  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }

  // ------------------------------------------------------------------ business facts ------------------------------------------------------------------
  /** Regular beds from a beds line: a king/queen/double bed sleeps 2, a single bed 1 ("2 king beds and 1 single bed + up to 10 extra mattresses" → 5). */
  function regularBeds(text) {
    var s = String(text || '').split('+')[0], n = 0, m;
    var re = /(\d+)\s+(king|queen|double|single)\s+beds?/gi;
    while ((m = re.exec(s))) n += Number(m[1]) * (/single/i.test(m[2]) ? 1 : 2);
    return n;
  }
  /** "From ₹5,100 to ₹10,100 a night" → [5100, 10100]. */
  function priceRange(text) { var a = String(text || '').match(/₹\s?[\d,]+/g) || []; return a.map(function (x) { return num(x); }).filter(function (x) { return x > 0; }); }
  /**
   * Facts per property id: { from, sleeps, suites: { unitId: { name, from, to, max, regular, extra } } }.
   * Suite ids are matched by the first word of the suite name (Classic Suite → classic), like FO_UNITS in app.js.
   */
  function factsFor(facts, properties) {
    var out = {}, villas = (facts && facts.villas) || [];
    (properties || []).forEach(function (p) {
      var v = villas.filter(function (x) { return norm(x.name) === norm(p.name); })[0];
      if (!v) return;
      var f = { name: v.name, from: num(v.from_price_inr_per_night), sleeps: num(v.sleeps), suites: {} };
      (v.units || []).forEach(function (u) {
        var id = norm(u.name).split(' ')[0], r = priceRange(u.price), reg = regularBeds(u.beds), max = num(u.max_guests);
        if (!id || /^all$/.test(id) || !r.length || !max) return;
        var lo = r[0], hi = r[1] || r[0], regular = reg && reg <= max ? reg : max;
        f.suites[id] = { name: u.name, from: lo, to: hi, max: max, regular: regular, extra: max > regular ? (hi - lo) / (max - regular) : 0,
          source: 'business facts: ' + u.name + ' "' + u.price + '"; regular beds from "' + String(u.beds || '').split('+')[0].trim() + '"' };
      });
      out[p.property_id] = f;
    });
    return out;
  }
  /** Price for a suite for g guests: from-price up to the regular beds, then the same step for each extra guest up to the top of the range. */
  function guestPrice(suite, base, g) {
    if (!suite) return base;
    var extra = suite.extra * (base / (suite.from || base));   // the per-guest step moves with the market like the base
    return Math.round(base + extra * Math.max(0, Math.min(g, suite.max) - suite.regular));
  }

  // ------------------------------------------------------------------ places ------------------------------------------------------------------
  /** Every place a stay can sleep: a whole villa, or each suite/unit of a villa that has them. */
  function placesOf(data, unitsOf, factsBy) {
    var out = [];
    (data.properties || []).forEach(function (p, pi) {
      var pid = p.property_id, units = unitsOf(pid) || [], target = p.active !== 'no';
      if (units.length) units.forEach(function (u, ui) {
        var fs = factsBy && factsBy[pid] && factsBy[pid].suites[u[0]];
        var sleeps = num(u[4]) || (fs && fs.max) || 0;
        out.push({ key: pid + '|' + u[0], pid: pid, unit: u[0], villa: p.name, label: u[2] || u[1], short: u[1], sleeps: sleeps, sleeps_known: sleeps > 0, target: target, order: pi * 100 + ui });
      });
      else { var s = num(p.sleeps) || (factsBy && factsBy[pid] && factsBy[pid].sleeps) || 0; out.push({ key: pid + '|', pid: pid, unit: '', villa: p.name, label: p.name, short: p.name, sleeps: s, sleeps_known: s > 0, target: target, order: pi * 100 }); }
    });
    return out;
  }

  // ------------------------------------------------------------------ 1. projected inventory calendar ------------------------------------------------------------------
  /**
   * project(data, { today, unitsOf, facts }) → { places, plan: { booking_id: {...} }, moves, unplaced, nights(from, n), gaps, summary }
   * Reads data.bookings, data.properties, data.blocks. Writes nothing.
   */
  function project(data, opts) {
    opts = opts || {};
    var today = opts.today || data.today || iso(Date.now()), unitsOf = opts.unitsOf || function () { return []; };
    var factsBy = opts.factsBy || factsFor(opts.facts, data.properties);
    var places = placesOf(data, unitsOf, factsBy), byKey = {}; places.forEach(function (p) { byKey[p.key] = p; });
    var blocks = (data.blocks || []).filter(function (x) { return x.end > today; });
    var stays = (data.bookings || []).filter(function (b) { return live(b) && b.checkout > today && b.checkin && b.checkout > b.checkin; });
    var occ = {}; places.forEach(function (p) { occ[p.key] = []; });
    function blocked(pid, a, z) { return blocks.some(function (x) { return x.property_id === pid && overlaps(a, z, x.start, x.end); }); }
    function freeFor(key, a, z) { return !occ[key].some(function (o) { return overlaps(a, z, o.a, o.z); }) && !blocked(byKey[key].pid, a, z); }
    function take(key, b, a, z) { occ[key].push({ a: a, z: z, id: b.booking_id }); }
    function fits(pl, g) { return !g || !pl.sleeps_known || g <= pl.sleeps; }
    var plan = {};
    function current(b) {
      var units = unitsOf(b.property_id) || [];
      if (!units.length) return byKey[b.property_id + '|'] ? b.property_id + '|' : null;
      return b.unit && byKey[b.property_id + '|' + b.unit] ? b.property_id + '|' + b.unit : null;
    }
    // a. keep: earliest booked first
    var order = stays.slice().sort(function (x, y) { var cx = String(x.created_at || x.checkin), cy = String(y.created_at || y.checkin); return cx < cy ? -1 : cx > cy ? 1 : x.checkin < y.checkin ? -1 : x.checkin > y.checkin ? 1 : x.booking_id < y.booking_id ? -1 : 1; });
    var pending = [];
    order.forEach(function (b) {
      var k = current(b), g = guestsOf(b), from = k || '';
      if (k && freeFor(k, b.checkin, b.checkout) && fits(byKey[k], g)) { take(k, b, b.checkin, b.checkout); plan[b.booking_id] = { booking: b, action: 'keep', from: from, to: [k], reason: '' }; return; }
      var why = !k ? ((unitsOf(b.property_id) || []).length ? 'no ' + ((opts.unitWord && opts.unitWord(b.property_id)) || 'suite') + ' allotted yet' : 'villa not set') : !fits(byKey[k], g) ? g + ' guests is more than ' + byKey[k].label + ' sleeps (' + byKey[k].sleeps + ')' : blocked(byKey[k].pid, b.checkin, b.checkout) ? byKey[k].villa + ' is blocked on these dates' : 'clashes with another stay in ' + byKey[k].label;
      pending.push({ b: b, from: from, why: why, tooBig: k && !fits(byKey[k], g) });
    });
    // b–d. place the rest: hardest to fit first (biggest group, then earliest arrival)
    pending.sort(function (x, y) { return guestsOf(y.b) - guestsOf(x.b) || (x.b.checkin < y.b.checkin ? -1 : x.b.checkin > y.b.checkin ? 1 : 0); });
    function rank(b, pl) { var g = guestsOf(b); return [pl.pid === b.property_id ? 0 : 1, pl.sleeps_known && g ? pl.sleeps - g : 999, pl.order]; }
    function cmp(a, c) { for (var i = 0; i < a.length; i++) if (a[i] !== c[i]) return a[i] - c[i]; return 0; }
    function best(b, a, z, exclude) {
      var g = guestsOf(b);
      return places.filter(function (pl) { return (pl.target || pl.pid === b.property_id) && pl.key !== exclude && fits(pl, g) && freeFor(pl.key, a, z); })
        .sort(function (p1, p2) { return cmp(rank(b, p1), rank(b, p2)); })[0] || null;
    }
    function combo(b) {   // a group bigger than one suite: the fewest free suites of one villa that together sleep it
      var g = guestsOf(b); if (!g) return null;
      var byPid = {}; places.forEach(function (pl) { if (pl.unit && pl.sleeps_known && (pl.target || pl.pid === b.property_id) && freeFor(pl.key, b.checkin, b.checkout)) (byPid[pl.pid] = byPid[pl.pid] || []).push(pl); });
      var bestSet = null;
      Object.keys(byPid).forEach(function (pid) {
        var list = byPid[pid], n = list.length;
        for (var mask = 1; mask < (1 << n) && n <= 10; mask++) {
          var set = list.filter(function (_, i) { return mask & (1 << i); }), cap = set.reduce(function (s, x) { return s + x.sleeps; }, 0);
          if (cap < g || set.length < 2) continue;
          var score = [pid === b.property_id ? 0 : 1, set.length, cap - g];
          if (!bestSet || cmp(score, bestSet.score) < 0) bestSet = { set: set, score: score };
        }
      });
      return bestSet ? bestSet.set : null;
    }
    function split(b) {   // one change of place part-way through the stay
      for (var d = add(b.checkin, 1); d < b.checkout; d = add(d, 1)) {
        var p1 = best(b, b.checkin, d), p2 = p1 && best(b, d, b.checkout);
        if (p1 && p2) return [{ key: p1.key, from: b.checkin, to: d }, { key: p2.key, from: d, to: b.checkout }];
      }
      return null;
    }
    pending.forEach(function (x) {
      var b = x.b, pl = best(b, b.checkin, b.checkout);
      if (pl) { take(pl.key, b, b.checkin, b.checkout); plan[b.booking_id] = { booking: b, action: x.from ? 'move' : 'allot', from: x.from, to: [pl.key], reason: x.why }; return; }
      var c = combo(b);
      if (c) { c.forEach(function (p) { take(p.key, b, b.checkin, b.checkout); }); plan[b.booking_id] = { booking: b, action: x.from ? 'move' : 'allot', from: x.from, to: c.map(function (p) { return p.key; }), reason: x.why + '; group needs ' + c.length + ' suites together' }; return; }
      if (x.tooBig) {   // nothing big enough is free: leave it where it is (its place is free) and warn
        var k0 = current(b);
        if (k0 && freeFor(k0, b.checkin, b.checkout)) { take(k0, b, b.checkin, b.checkout); plan[b.booking_id] = { booking: b, action: 'keep', from: x.from, to: [k0], reason: x.why + '; nothing bigger is free on these nights', warning: 'too_big' }; return; }
      }
      var sp = split(b);
      if (sp) { sp.forEach(function (s) { take(s.key, b, s.from, s.to); }); plan[b.booking_id] = { booking: b, action: 'split', from: x.from, to: sp.map(function (s) { return s.key; }), segments: sp, reason: x.why + '; no single place is free for every night' }; return; }
      plan[b.booking_id] = { booking: b, action: 'unplaced', from: x.from, to: [], reason: x.why + '; no free place sleeps ' + (guestsOf(b) || 'this group') + ' for these nights' };
    });
    var list = Object.keys(plan).map(function (id) { return plan[id]; });
    var moves = list.filter(function (p) { return p.action !== 'keep' || p.warning; }).sort(function (a, c) { return a.booking.checkin < c.booking.checkin ? -1 : 1; });
    /** Who sleeps where on each night, per place (projected), for `n` nights from `from`. */
    function nights(from, n) {
      var dates = []; for (var i = 0; i < n; i++) dates.push(add(from, i));
      return { dates: dates, rows: places.map(function (pl) {
        return { place: pl, cells: dates.map(function (d) {
          var o = occ[pl.key].filter(function (x) { return x.a <= d && x.z > d; })[0];
          return o ? { id: o.id, action: plan[o.id] ? plan[o.id].action : 'keep', start: o.a === d, end: add(d, 1) === o.z } : blocked(pl.pid, d, add(d, 1)) ? { blocked: true } : null;
        }) };
      }) };
    }
    /** Units free to sell per villa on a night (projected): what the channel calendar could offer. */
    function freeOn(d) {
      var o = {}; places.filter(function (pl) { return pl.target; }).forEach(function (pl) { var e = o[pl.pid] = o[pl.pid] || { pid: pl.pid, villa: pl.villa, total: 0, free: 0, freePlaces: [] }; e.total++; if (freeFor(pl.key, d, add(d, 1))) { e.free++; e.freePlaces.push(pl.key); } });
      return o;
    }
    /** Single free nights with a stay on both sides (orphan or gap nights): hard to sell at full price. */
    function gaps(from, n) {
      var out = [];
      places.filter(function (pl) { return pl.target; }).forEach(function (pl) {
        for (var i = 0; i < n; i++) {
          var d = add(from, i);
          if (freeFor(pl.key, d, add(d, 1)) && !freeFor(pl.key, add(d, -1), d) && !freeFor(pl.key, add(d, 1), add(d, 2))) out.push({ date: d, key: pl.key, pid: pl.pid, label: pl.label, villa: pl.villa });
        }
      });
      return out;
    }
    var count = function (a) { return list.filter(function (p) { return p.action === a; }).length; };
    return { today: today, places: places, byKey: byKey, plan: plan, moves: moves, unplaced: list.filter(function (p) { return p.action === 'unplaced'; }),
      nights: nights, freeOn: freeOn, gaps: gaps, isFree: function (key, d) { return freeFor(key, d, add(d, 1)); },
      summary: { stays: list.length, keep: count('keep'), allot: count('allot'), move: count('move'), split: count('split'), unplaced: count('unplaced'), warnings: list.filter(function (p) { return p.warning; }).length } };
  }

  // ------------------------------------------------------------------ 2. OTA fee model (full) ------------------------------------------------------------------
  var CH_LEDGER = { mmt: ['MakeMyTrip', 'Goibibo', 'MakeMyTrip / Goibibo'], booking: ['Booking.com'], airbnb: ['Airbnb'] };
  var CH_NAME = { mmt: 'MakeMyTrip / Goibibo', booking: 'Booking.com', airbnb: 'Airbnb' };
  /** Room GST slab in India from 22 Sep 2025: 5% (no input credit) up to ₹7,500 a night, 18% above (PIB factsheet, 22 Sep 2025). */
  function roomGstPct(valuePerNight) { return valuePerNight > 7500 ? 18 : 5; }
  /** The channel model for one night with the right GST slab when GST is inside the price. */
  function modelFor(M, model, priceGuess) {
    var m = M.earnModel(model || {});
    if (m.price_includes_gst) { var base = priceGuess * (1 - m.discount_pct / 100) / (1 + m.room_gst_pct / 100); m = Object.assign({}, m, { room_gst_pct: roomGstPct(base) }); }
    return m;
  }
  /** Channel price that keeps `net` after every OTA deduction, rounded up to `round`, plus the step-by-step payout. */
  function otaPrice(M, model, net, date, markup, round) {
    round = round || 50;
    var m = M.earnModel(model || {}), p = M.priceForKeep(m, net, date);
    m = modelFor(M, model, p); p = M.priceForKeep(m, net, date);            // second pass with the slab the first price falls in
    p = Math.ceil(p * (1 + (markup || 0)) / round) * round;
    var e = M.otaEarn(m, p, date);
    return { price: p, earn: e, model: m };
  }
  /** What the Pricing Desk's simple rule (price = net ÷ (1 − commission)) would ask, and what it really pays out. */
  function simplePrice(M, model, net, date, round) {
    var m = M.earnModel(model || {}), c = m.commission_pct / 100, p = Math.ceil(net / (1 - c) / (round || 100)) * (round || 100);
    return { price: p, keep: M.otaEarn(modelFor(M, model, p), p, date).keep };
  }

  // ------------------------------------------------------------------ 3. AI price setter ------------------------------------------------------------------
  /**
   * priceSetter(data, { desk, metrics, facts, unitsOf, today, days, floor: 'published'|'market', proj, channels })
   * → { rows: [ { pid, unit, label, date, net, steps[], chance, confidence, guests: [{g, price}], ota: { ch: {...} }, direct } ], flags[] }
   */
  function priceSetter(data, opts) {
    opts = opts || {};
    var D = opts.desk, M = opts.metrics, today = opts.today || data.today || iso(Date.now()), n = opts.days || 30;
    var factsBy = opts.factsBy || factsFor(opts.facts, data.properties), unitsOf = opts.unitsOf || function () { return []; };
    var proj = opts.proj || project(data, { today: today, unitsOf: unitsOf, factsBy: factsBy });
    var cm = data.channel_manager || {}, settings = cm.settings || {}, earn = cm.earn || {};
    var chans = opts.channels || ['booking', 'airbnb', 'mmt'];
    var deskCfg = D ? D.settings(data) : null, deskProps = deskCfg ? deskCfg.properties : [];
    var gapSet = {}; proj.gaps(today, n + 1).forEach(function (g) { gapSet[g.key + '|' + g.date] = 1; });
    var targets = proj.places.filter(function (p) { return p.target; }), rows = [], flags = [];
    var cal = {};
    (data.properties || []).forEach(function (p) {
      if (p.active === 'no') return;
      var pid = p.property_id, cx = null;
      if (D && deskProps.indexOf(pid) >= 0) { try { cx = D.ctxFor(data, pid); } catch (e) { cx = null; } }
      var f = factsBy[pid] || {}, base = cx ? cx.base : (num(p.from_rate) || f.from || 0);
      var list = [];
      for (var i = 0; i < n; i++) {
        var d = add(today, i), q = null;
        if (cx) { try { q = D.quote(data, cx, d); } catch (e) { q = null; } }
        var calIdx = 1; if (!q && D) { try { calIdx = D.calIndex(data, pid, d, Date.parse(data.serverTime || new Date().toISOString())) || 1; } catch (e) { calIdx = 1; } }
        list.push({ date: d, q: q, mult: q && base ? q.price / base : calIdx, chance: q && q.fill ? q.fill.chance : null, confidence: q ? q.confidence : null, median: q && q.market ? q.market.median : null,
          src: q ? 'Pricing Desk (' + q.mode + ' mode), ' + (q.fill && q.fill.source === 'observed' ? 'competitor prices checked for this night' : 'market forecast') : 'published from-price × calendar signals (this villa is not on the Pricing Desk)' });
      }
      cal[pid] = { base: base, list: list, desk: !!cx, from: f.from || num(p.from_rate) };
    });
    var occAt = {};
    for (var i = 0; i < n; i++) { var d0 = add(today, i), fo = proj.freeOn(d0), tot = 0, fr = 0; Object.keys(fo).forEach(function (k) { tot += fo[k].total; fr += fo[k].free; }); occAt[d0] = tot ? 1 - fr / tot : 0; }
    targets.forEach(function (pl) {
      var c = cal[pl.pid]; if (!c) return;
      var suite = factsBy[pl.pid] && factsBy[pl.pid].suites[pl.unit], published = suite ? suite.from : c.from;
      c.list.forEach(function (x) {
        var steps = [], net = Math.round((published || c.base) * x.mult);
        steps.push({ label: (suite ? suite.name + ' from-price' : 'From-price') + (c.desk ? ' × market' : ' × calendar signals'), value: net, basis: x.src + (published ? '; published from-price ₹' + Number(published).toLocaleString('en-IN') : '') });
        var occ = occAt[x.date] || 0;
        if (occ >= 0.75) { net = Math.round(net * 1.08); steps.push({ label: 'Your villas ' + Math.round(occ * 100) + '% full that night', value: net, basis: '+8% when 75% or more of your places are taken (projected calendar)' }); }
        else if (occ >= 0.5) { net = Math.round(net * 1.04); steps.push({ label: 'Your villas ' + Math.round(occ * 100) + '% full that night', value: net, basis: '+4% when half or more of your places are taken (projected calendar)' }); }
        var gap = gapSet[pl.key + '|' + x.date];
        if (gap) { net = Math.round(net * 0.9); steps.push({ label: 'Gap night between two stays', value: net, basis: '−10% to sell a single free night (orphan-day rule)' }); }
        var floor = opts.floor === 'market' ? 0 : published || 0;
        if (floor && net < floor) { net = floor; steps.push({ label: 'Raised to your published price', value: net, basis: 'floor: never below the from-price in business facts' }); }
        net = Math.round(net / 50) * 50;
        var booked = !proj.isFree(pl.key, x.date);
        var ota = {}, lowest = Infinity;
        chans.forEach(function (ch) {
          var st = settings[ch] || {}, model = Object.assign({}, earn[ch] || {}, has(st.commission) ? { commission_pct: num(st.commission) * 100 } : {});
          var r = otaPrice(M, model, net, x.date, num(st.markup), 50), s = simplePrice(M, model, net, x.date, 100);
          ota[ch] = { price: r.price, keep: r.earn.keep, earn: r.earn, commission_pct: r.model.commission_pct, desk_price: s.price, desk_keep: s.keep, short: net - s.keep };
          lowest = Math.min(lowest, r.price);
        });
        var dd = deskCfg ? num(deskCfg.direct_discount) : 0.05, direct = Math.max(net, Math.round(lowest * (1 - dd) / 50) * 50);
        var guests = suite ? (function () { var o = []; for (var g = suite.regular; g <= suite.max; g++) o.push({ g: g, price: Math.round(guestPrice(suite, net, g) / 50) * 50 }); return o; })() : [];
        rows.push({ key: pl.key, pid: pl.pid, unit: pl.unit, label: pl.label, villa: pl.villa, date: x.date, net: net, steps: steps, chance: x.chance, confidence: x.confidence, market_median: x.median, booked: booked, gap: !!gap, occupancy: occ, ota: ota, direct: direct, guests: guests, suite: suite || null, desk: c.desk });
      });
    });
    chans.forEach(function (ch) {
      var st = settings[ch] || {}, m = M.earnModel(Object.assign({}, earn[ch] || {}, has(st.commission) ? { commission_pct: num(st.commission) * 100 } : {}));
      if (ch === 'airbnb' && m.commission_pct < 15.5) flags.push({ ch: ch, text: 'Airbnb: your setting is ' + m.commission_pct + '%; Airbnb\'s help page says most hosts now pay a single 15.5% fee. Check one Airbnb payout and update Channel Manager → Earnings & fees.' });
      if (m.price_includes_gst && m.room_gst_pct === 5) flags.push({ ch: ch, text: CH_NAME[ch] + ': prices include room GST at 5% for every price; above ₹7,500 a night the rate is 18%. This page uses the right slab per night.' });
    });
    var chRows = (data.channels || []); chans.forEach(function (ch) {
      var st = settings[ch]; if (!st || !has(st.commission)) return;
      var sheet = chRows.filter(function (r) { return CH_LEDGER[ch].indexOf(r.channel) >= 0 && has(r.commission_pct); })[0];
      if (sheet && Math.abs(num(sheet.commission_pct) - num(st.commission) * 100) > 0.05) flags.push({ ch: ch, text: CH_NAME[ch] + ': booking reports use ' + num(sheet.commission_pct) + '% (Channels list) but Channel Manager uses ' + Math.round(num(st.commission) * 1000) / 10 + '%. Pick one so finance and pricing agree.' });
    });
    return { rows: rows, flags: flags, today: today, days: n, channels: chans };
  }

  // ------------------------------------------------------------------ 4. channel earnings for booked stays ------------------------------------------------------------------
  function chOf(channel) { var c = String(channel || ''); for (var k in CH_LEDGER) if (CH_LEDGER[k].some(function (x) { return c.toLowerCase().indexOf(x.toLowerCase()) === 0; })) return k; return null; }
  /** Future (and in-house) stays per channel: gross, commission, GST on commission, TCS/TDS, expected payout, collected, still due. */
  function channelEarnings(data, opts) {
    opts = opts || {}; var M = opts.metrics, today = opts.today || data.today || iso(Date.now());
    var cm = data.channel_manager || {}, settings = cm.settings || {}, earn = cm.earn || {}, pay = M.paymentsBy(data.payments || []);
    var by = {}, rows = [];
    (data.bookings || []).filter(function (b) { return live(b) && b.checkout > today; }).forEach(function (b) {
      var gross = M.netAmount(b), direct = M.isDirect(b.channel, data.channels), ch = direct ? null : chOf(b.channel), key = direct ? 'Direct' : ch ? CH_NAME[ch] : (b.channel || 'Other');
      var e = { commission: 0, gst_on_commission: 0, tcs: 0, tds: 0, keep: gross }, basis = 'direct';
      if (!direct) {
        if (has(b.commission)) { e = { commission: num(b.commission), gst_on_commission: Math.round(num(b.commission) * 0.18), tcs: 0, tds: Math.round(gross * 0.001), keep: 0 }; e.keep = gross - e.commission - e.gst_on_commission - e.tds; basis = 'recorded on the booking'; }
        else if (ch) { var st = settings[ch] || {}, model = Object.assign({}, earn[ch] || {}, has(st.commission) ? { commission_pct: num(st.commission) * 100 } : {}); var mm = modelFor(M, model, gross / Math.max(1, num(b.nights) || 1)), x = M.otaEarn(mm, gross, ''); e = { commission: x.commission, gst_on_commission: x.gst_on_commission, tcs: x.tcs, tds: x.tds, keep: x.keep }; basis = 'Channel Manager fee model (' + mm.commission_pct + '%)'; }
        else { var c = M.commissionOf(b, data.channels); e = { commission: c.amount, gst_on_commission: Math.round(c.amount * 0.18), tcs: 0, tds: 0, keep: gross - c.amount - Math.round(c.amount * 0.18) }; basis = c.basis; }
      }
      var p = pay[b.booking_id] || { paid: 0, refunded: 0 }, collected = p.paid - p.refunded;
      var r = { booking_id: b.booking_id, channel: key, checkin: b.checkin, checkout: b.checkout, nights: num(b.nights), gross: gross, commission: Math.round(e.commission), gst_on_commission: Math.round(e.gst_on_commission), withheld: Math.round(e.tcs + e.tds), keep: Math.round(e.keep), collected: collected, basis: basis };
      rows.push(r);
      var a = by[key] = by[key] || { channel: key, stays: 0, nights: 0, gross: 0, commission: 0, gst_on_commission: 0, withheld: 0, keep: 0, collected: 0 };
      a.stays++; a.nights += r.nights; a.gross += r.gross; a.commission += r.commission; a.gst_on_commission += r.gst_on_commission; a.withheld += r.withheld; a.keep += r.keep; a.collected += collected;
    });
    var list = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.gross - a.gross; });
    return { rows: rows, channels: list, total: list.reduce(function (s, x) { ['stays', 'nights', 'gross', 'commission', 'gst_on_commission', 'withheld', 'keep', 'collected'].forEach(function (f) { s[f] += x[f]; }); return s; }, { stays: 0, nights: 0, gross: 0, commission: 0, gst_on_commission: 0, withheld: 0, keep: 0, collected: 0 }) };
  }

  return { regularBeds: regularBeds, priceRange: priceRange, factsFor: factsFor, guestPrice: guestPrice, placesOf: placesOf, project: project,
    roomGstPct: roomGstPct, otaPrice: otaPrice, simplePrice: simplePrice, priceSetter: priceSetter, channelEarnings: channelEarnings, chOf: chOf, CH_NAME: CH_NAME };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = FoRevenue;
