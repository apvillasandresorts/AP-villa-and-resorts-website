/**
 * AP Villas Founder OS · Marketing lab engine (Dec 2026).
 * Monte Carlo of a monthly marketing mix (Google Search, Meta click-to-WhatsApp, Justdial) → incremental bookings, revenue and
 * profit after ad spend, for the next months, shaped by the Ujjain market season (FoInsights.marketIndex).
 * Same model and default ranges as the "Performance marketing plan" PDF (26 Dec 2026). Every range is an assumption until it is
 * replaced by measured figures: calibrate() swaps in your own booking value, Google Ads cost per click and conversion rate when
 * enough data exists, and says which inputs are measured. Runs in the browser and in Node tests. No guest data is used or shown.
 */
var FoMarketingLab = (function () {
  'use strict';
  var GST = 0.18;
  function M() { return typeof FoMetrics !== 'undefined' ? FoMetrics : (typeof require !== 'undefined' ? require('./metrics.js') : null); }
  function I() { return typeof FoInsights !== 'undefined' ? FoInsights : (typeof require !== 'undefined' ? require('./insights.js') : null); }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[₹,\s%]/g, '')); return isFinite(n) ? n : 0; }
  function add(d, n) { return new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }

  /** Default ranges: [low, likely, high] (triangular) unless noted. Sources and reasons are in the PDF's assumptions table. */
  var DEFAULTS = {
    value_p10: 6000, value_p90: 14000,          // net room revenue per direct booking (ledger Oct–Dec 2026 averaged ~₹9,800; group outlier left out)
    margin: [0.70, 0.80, 0.88],                 // assumption: after cleaning, laundry, power, toiletries
    google: { cpc_p10: 12, cpc_p90: 35, cap: [250, 450, 800], enquiry: [0.04, 0.08, 0.14], close: [0.10, 0.18, 0.30], incr: [0.55, 0.75, 0.90] },
    meta: { per_chat: [25, 45, 90], close: [0.01, 0.025, 0.05], incr: [0.60, 0.80, 0.95] },
    justdial: { fee: 3000, low_calls: [15, 17.5, 20], delivery: [0.30, 0.60, 1.00], relevant: [0.25, 0.45, 0.65], close: [0.08, 0.15, 0.25], incr: [0.60, 0.80, 0.95] },
  };
  var PRESETS = [
    { key: 'D', label: 'Google Search + Meta retargeting (recommended)', google: 4200, meta: 1800, justdial: false },
    { key: 'A', label: 'Google Search only', google: 6000, meta: 0, justdial: false },
    { key: 'C', label: 'Justdial + Google Search', google: 2460, meta: 0, justdial: true },
    { key: 'B', label: 'Meta only', google: 0, meta: 6000, justdial: false },
    { key: 'F', label: 'Justdial only', google: 0, meta: 0, justdial: true },
  ];

  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function tri(r, a) { var lo = a[0], md = a[1], hi = a[2], u = r(), c = (md - lo) / ((hi - lo) || 1); return u < c ? lo + Math.sqrt(u * (hi - lo) * (md - lo)) : hi - Math.sqrt((1 - u) * (hi - lo) * (hi - md)); }
  function normal(r) { var u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function logn(r, p10, p90) { var mu = (Math.log(p10) + Math.log(p90)) / 2, s = (Math.log(p90) - Math.log(p10)) / 2.5631; return Math.exp(mu + s * normal(r)); }
  function poisson(r, l) { if (l <= 0) return 0; if (l > 30) return Math.max(0, Math.round(l + Math.sqrt(l) * normal(r))); var L = Math.exp(-l), k = 0, p = 1; do { k++; p *= r(); } while (p > L); return k - 1; }
  function q(a, p) { var s = a.slice().sort(function (x, y) { return x - y; }), i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); }

  /** Expected bookings from one month of one mix in one draw (before Poisson). idx = market index of the month; minIdx = quietest month's. */
  function draw(r, P, mix, idx, minIdx) {
    var b = 0, spend = 0, G = P.google, Me = P.meta, J = P.justdial;
    if (mix.google > 0) {
      var cpc = logn(r, G.cpc_p10, G.cpc_p90) * Math.pow(idx, 0.3) * Math.pow(mix.google / 3000, 0.15);
      var clicks = Math.min(mix.google / (1 + GST) / cpc, tri(r, G.cap) * idx);
      b += clicks * tri(r, G.enquiry) * Math.sqrt(idx) * tri(r, G.close) * tri(r, G.incr); spend += mix.google;
    }
    if (mix.meta > 0) {
      var chats = mix.meta / (1 + GST) / (tri(r, Me.per_chat) * Math.pow(idx, 0.2) * Math.pow(mix.meta / 2000, 0.1));
      b += chats * tri(r, Me.close) * Math.sqrt(idx) * tri(r, Me.incr); spend += mix.meta;
    }
    if (mix.justdial) {
      var calls = Math.min(60, tri(r, J.low_calls) * idx / (minIdx || 1)) * tri(r, J.delivery);
      b += calls * tri(r, J.relevant) * tri(r, J.close) * tri(r, J.incr); spend += (mix.justdial_fee || J.fee) * (1 + GST);
    }
    return { b: b, spend: spend };
  }

  /** Simulate a mix over the given months. Returns per-month and per-month-average results with P10/P50/P90 and chance of profit. */
  function simulate(opts) {
    var P = opts.params || DEFAULTS, mix = opts.mix, months = opts.months, idx = opts.index || {}, n = opts.n || 4000, r = rng(opts.seed || 20261226);
    var vals = Object.keys(idx).map(function (k) { return idx[k]; }), minIdx = vals.length ? Math.min.apply(null, vals) : 1;
    var net = [], bk = [], rev = [], spendT = 0, expB = 0;
    for (var s = 0; s < n; s++) {
      var value = logn(r, P.value_p10, P.value_p90), margin = tri(r, P.margin), tb = 0, tr = 0, ts = 0;
      months.forEach(function (m) { var d = draw(r, P, mix, idx[m.slice(5, 7)] || 1, minIdx), k = poisson(r, d.b); tb += k; tr += k * value; ts += d.spend; expB += d.b; });
      var per = months.length || 1; bk.push(tb / per); rev.push(tr / per); net.push((tr * margin - ts) / per); spendT += ts / per;
    }
    var spend = spendT / n, meanB = bk.reduce(function (a, b) { return a + b; }, 0) / n, meanRev = rev.reduce(function (a, b) { return a + b; }, 0) / n;
    return { spend: spend, bookings: meanB, revenue: meanRev, net_mean: net.reduce(function (a, b) { return a + b; }, 0) / n, net_p10: q(net, 0.1), net_p50: q(net, 0.5), net_p90: q(net, 0.9),
      p_profit: net.filter(function (v) { return v > 0; }).length / n, cost_per_booking: expB > 0 ? spend / (expB / n / (months.length || 1)) : null, roas: spend ? meanRev / spend : null };
  }

  /** Swap assumptions for your own figures where there is enough data. Returns { params, measured: [labels], notes: [] }. */
  function calibrate(data, adStats, today) {
    var P = JSON.parse(JSON.stringify(DEFAULTS)), measured = [], notes = [], Mx = M(), from = add(today, -180);
    var direct = (data.bookings || []).filter(function (b) { return b.status === 'confirmed' && b.checkin >= from && b.checkin < today && Mx && Mx.isDirect(b.channel, data.channels || []); }).map(function (b) { return Mx.netAmount(b); }).filter(function (v) { return v > 0; });
    if (direct.length >= 8) {
      var med = q(direct, 0.5), kept = direct.filter(function (v) { return v <= med * 4; });   // a whole-property group stay is not a typical ad booking
      P.value_p10 = Math.max(1000, Math.round(q(kept, 0.1))); P.value_p90 = Math.max(P.value_p10 + 500, Math.round(q(kept, 0.9)));
      measured.push('Booking value: your ' + kept.length + ' direct bookings in the last 180 days' + (kept.length < direct.length ? ' (' + (direct.length - kept.length) + ' very large group booking left out)' : ''));
    } else notes.push('Booking value uses the plan\'s range until you have 8+ direct bookings in 180 days.');
    var g = (adStats || []).filter(function (a) { return a.platform === 'google_ads' && String(a.date) >= add(today, -60); }), sp = 0, cl = 0, cv = 0;
    g.forEach(function (a) { sp += num(a.spend); cl += num(a.clicks); cv += num(a.conversions); });
    if (cl >= 50 && sp > 0) { var cpc = sp / cl; P.google.cpc_p10 = Math.round(cpc * 0.8); P.google.cpc_p90 = Math.round(cpc * 1.25); measured.push('Google cost per click: ₹' + Math.round(cpc) + ' from ' + Math.round(cl) + ' clicks in 60 days'); }
    else notes.push('Google cost per click uses the India benchmark range (₹12–35) until 50+ clicks are imported in Ad campaigns.');
    if (cl >= 50 && cv >= 5) { var cr = cv / cl; P.google.enquiry = [cr * 0.7, cr, Math.min(0.5, cr * 1.3)]; measured.push('Click → enquiry: ' + (Math.round(cr * 1000) / 10) + '% from Google Ads conversions'); }
    return { params: P, measured: measured, notes: notes };
  }

  /** Justdial test tracker: logged leads and bookings since the start date vs break-even. */
  function justdialTrack(data, crmLeads, start, today, fee, value, margin) {
    var leads = (crmLeads || []).filter(function (l) { return /justdial/i.test(l.source || '') && String(l.created_at || '').slice(0, 10) >= start; }).length;
    var bks = (data.bookings || []).filter(function (b) { return b.status !== 'void' && /justdial/i.test(b.acquisition_source || '') && M().dateOf(b.created_at) >= start; });
    var days = Math.max(1, Math.round((Date.parse(today) - Date.parse(start)) / 86400000)), months = days / 30.4, cost = (fee || 3000) * (1 + GST) * Math.max(1, Math.ceil(months));
    var be = (fee || 3000) * (1 + GST) / ((value || 9000) * (margin || 0.8));
    var verdict = days < 90 ? 'running (' + days + ' of 90 days)' : bks.length >= 2 && cost / bks.length <= 4500 ? 'keep: ' + bks.length + ' bookings, ₹' + Math.round(cost / bks.length) + ' each' : 'stop: ' + bks.length + ' booking(s) in ' + days + ' days';
    return { leads: leads, bookings: bks.length, days: days, cost: cost, breakeven_per_month: be, verdict: verdict };
  }

  function months(today, k) { var out = [], y = +today.slice(0, 4), m = +today.slice(5, 7); for (var i = 1; i <= k; i++) { var mm = m + i, yy = y + Math.floor((mm - 1) / 12); mm = ((mm - 1) % 12) + 1; out.push(yy + '-' + (mm < 10 ? '0' : '') + mm); } return out; }

  return { DEFAULTS: DEFAULTS, PRESETS: PRESETS, simulate: simulate, calibrate: calibrate, justdialTrack: justdialTrack, nextMonths: months, GST: GST };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = FoMarketingLab;
