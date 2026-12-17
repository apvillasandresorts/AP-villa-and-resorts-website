/**
 * AP Villas Founder OS · metric dictionary (one definition, used everywhere).
 * Runs in the browser (/founder/), in Node tests (tests/founder/) and is pasted into Apps Script as FoMetrics.gs
 * for scheduled reports, so the portal, the reports and the tests always agree.
 *
 * Inventory unit: the villa-night (each villa is rented whole, 1 unit per villa). Rooms are never mixed in.
 * Stay-date metrics (occupancy, ADR, RevPAR, revenue) spread each booking's accommodation revenue evenly over its nights.
 * Booking-date metrics (booking value, cancellations, lead time, channel mix) use the date the booking was made.
 * Dates are calendar dates in Asia/Kolkata written as YYYY-MM-DD, so there is no time-zone drift.
 */
var FoMetrics = (function () {
  var DAY = 86400000;
  var OCCUPYING = ['confirmed'];                 // statuses that use a villa-night
  var COUNTED = ['tentative', 'confirmed', 'cancelled', 'no_show'];   // real booking attempts ('void' = test/duplicate, excluded everywhere)

  var DEFINITIONS = {
    gross_booking_value: { label: 'Gross booking value', basis: 'booking date', formula: 'Sum of booking amounts (before discounts) for bookings made in the period, including ones later cancelled. Void records excluded.' },
    confirmed_booking_value: { label: 'Confirmed booking value', basis: 'booking date', formula: 'Booking amount − discount for bookings made in the period that are still confirmed.' },
    net_accommodation_revenue: { label: 'Net accommodation revenue', basis: 'stay date', formula: '(Booking amount − discount − taxes) of confirmed stays, spread evenly over their nights; only nights inside the period count. Cancellation fees kept are reported separately.' },
    revenue_after_commission: { label: 'Revenue after OTA commission', basis: 'stay date', formula: 'Net accommodation revenue − channel commission (recorded, or estimated from the channel rate you set) on the same nights.' },
    cash_collected: { label: 'Cash collected', basis: 'payment date', formula: 'Payments received in the period (not booking value, not revenue).' },
    refunds: { label: 'Refunds', basis: 'payment date', formula: 'Refunds paid out in the period.' },
    outstanding_receivables: { label: 'Outstanding receivables', basis: 'as of today', formula: 'For confirmed and no-show bookings: (amount − discount + kept fees) − payments + refunds, where positive.' },
    occupancy: { label: 'Occupancy', basis: 'stay date', formula: 'Occupied villa-nights ÷ available villa-nights (villas × days, minus maintenance/owner blocks).' },
    adr: { label: 'ADR', basis: 'stay date', formula: 'Net accommodation revenue ÷ occupied villa-nights.' },
    revpar: { label: 'RevPAR', basis: 'stay date', formula: 'Net accommodation revenue ÷ available villa-nights (= occupancy × ADR).' },
    alos: { label: 'Average length of stay', basis: 'arrival date', formula: 'Nights ÷ confirmed arrivals in the period.' },
    lead_time: { label: 'Booking lead time', basis: 'booking date', formula: 'Days from booking to check-in. Only bookings with a real booking date; e-check-in dates are a proxy and shown separately.' },
    avg_booking_value: { label: 'Average booking value', basis: 'booking date', formula: 'Gross booking value ÷ bookings made.' },
    confirmed_bookings: { label: 'Confirmed bookings', basis: 'booking date', formula: 'Bookings made in the period whose status is confirmed (not tentative, cancelled, no-show or void).' },
    cancellation_rate: { label: 'Cancellation rate', basis: 'booking date', formula: 'Cancelled ÷ bookings made in the period (void excluded).' },
    no_show_rate: { label: 'No-show rate', basis: 'booking date', formula: 'No-shows ÷ bookings made in the period.' },
    commission_cost: { label: 'Channel commission', basis: 'booking date', formula: 'Commission recorded on bookings made in the period; where blank, channel rate × amount (marked estimated); unknown if neither exists.' },
    direct_share: { label: 'Direct booking share', basis: 'booking date', formula: 'Direct (WhatsApp, phone, website, walk-in) bookings ÷ all bookings made, by count and by value.' },
    contribution_margin: { label: 'Contribution margin', basis: 'stay date', formula: 'Revenue after commission − payment fees − variable costs. Unavailable until costs are recorded.' },
    website_conversion: { label: 'Website conversion rate', basis: 'GA4', formula: 'Booking-intent events ÷ sessions, from Google Analytics. Unavailable until GA4 reporting is connected.' },
  };

  function t(d) { return Date.parse(d + 'T00:00:00Z'); }
  function iso(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function addDays(d, n) { return iso(t(d) + n * DAY); }
  function days(from, to) { return Math.round((t(to) - t(from)) / DAY) + 1; }   // inclusive
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[₹,\s]/g, '')); return isFinite(n) ? n : 0; }
  function has(v) { var s = String(v == null ? '' : v).replace(/[₹,\s]/g, ''); return s !== '' && isFinite(Number(s)); }
  function dateOf(ts) { return String(ts || '').slice(0, 10); }   // timestamps are stored in IST, so the first 10 chars are the IST date
  function weekday(d) { return new Date(t(d)).getUTCDay(); }      // 0 Sun … 6 Sat
  function isDirect(ch, channels) {
    var c = (channels || []).filter(function (x) { return x.channel === ch; })[0];
    if (c) return c.kind === 'direct';
    return /^direct|walk-in/i.test(ch || '');
  }
  function netAmount(b) { return Math.max(0, num(b.gross_amount) - num(b.discount) - num(b.taxes)); }

  /** Commission for one booking: {amount, basis: 'recorded'|'estimated'|'direct'|'unknown'} */
  function commissionOf(b, channels) {
    if (has(b.commission)) return { amount: num(b.commission), basis: 'recorded' };
    if (isDirect(b.channel, channels)) return { amount: 0, basis: 'direct' };
    var c = (channels || []).filter(function (x) { return x.channel === b.channel; })[0];
    if (c && has(c.commission_pct) && has(b.gross_amount)) return { amount: Math.round(num(b.gross_amount) * num(c.commission_pct)) / 100, basis: 'estimated' };
    return { amount: 0, basis: 'unknown' };
  }

  function paymentsBy(payments) {
    var o = {};
    (payments || []).forEach(function (p) {
      var x = o[p.booking_id] || (o[p.booking_id] = { paid: 0, refunded: 0 });
      if (p.type === 'refund') x.refunded += num(p.amount); else x.paid += num(p.amount);
    });
    return o;
  }

  /** Bookings after filters (property, channel). Void records never count. */
  function scope(data, f) {
    f = f || {};
    return (data.bookings || []).filter(function (b) {
      if (b.status === 'void') return false;
      if (f.property && f.property !== 'all' && b.property_id !== f.property) return false;
      if (f.channel && f.channel !== 'all' && b.channel !== f.channel) return false;
      return true;
    });
  }
  function activeProps(data, f) {
    return (data.properties || []).filter(function (p) { return String(p.active) !== 'no' && (!f || !f.property || f.property === 'all' || p.property_id === f.property); });
  }

  /** Villa-nights available in [from, to]: villas × days − blocked nights. */
  function available(data, from, to, f) {
    var props = activeProps(data, f), total = 0;
    props.forEach(function (p) {
      var units = num(p.units) || 1, n = days(from, to) * units;
      (data.blocks || []).forEach(function (bl) {
        if (bl.property_id !== p.property_id) return;
        var s = bl.start > from ? bl.start : from, e = addDays(bl.end, -1) < to ? addDays(bl.end, -1) : to;   // a block's end date is the first free night
        if (e >= s) n -= days(s, e);
      });
      total += Math.max(0, n);
    });
    return total;
  }

  /** Night-by-night stay ledger inside [from, to]: [{date, booking, revenue, commission}] */
  function nights(data, from, to, f) {
    var out = [];
    scope(data, f).forEach(function (b) {
      if (OCCUPYING.indexOf(b.status) < 0 || !b.property_id || !b.checkin || !b.checkout) return;
      var n = Math.round((t(b.checkout) - t(b.checkin)) / DAY); if (n <= 0) return;
      var per = netAmount(b) / n, com = commissionOf(b, data.channels), perC = com.amount / n;
      for (var i = 0; i < n; i++) {
        var d = addDays(b.checkin, i);
        if (d >= from && d <= to) out.push({ date: d, booking: b, revenue: per, commission: perC, hasAmount: has(b.gross_amount) });
      }
    });
    return out;
  }

  function compute(data, from, to, f) {
    f = f || {};
    var today = data.today || iso(Date.now());
    var all = scope(data, f), pay = paymentsBy(data.payments);
    var avail = available(data, from, to, f);
    var ns = nights(data, from, to, f);
    var occ = ns.length, rev = 0, com = 0, missingAmtNights = 0;
    ns.forEach(function (x) { rev += x.revenue; com += x.commission; if (!x.hasAmount) missingAmtNights++; });

    var made = all.filter(function (b) { var d = dateOf(b.created_at); return d && d >= from && d <= to; });
    var counted = made.filter(function (b) { return COUNTED.indexOf(b.status) >= 0; });
    var gbv = 0, cbv = 0, cancelled = 0, noshow = 0, directN = 0, directV = 0, comm = 0, commBasis = { recorded: 0, estimated: 0, direct: 0, unknown: 0 };
    var leads = [], proxyLeads = [];
    counted.forEach(function (b) {
      gbv += num(b.gross_amount);
      if (b.status === 'confirmed') cbv += num(b.gross_amount) - num(b.discount);
      if (b.status === 'cancelled') cancelled++;
      if (b.status === 'no_show') noshow++;
      if (isDirect(b.channel, data.channels)) { directN++; directV += num(b.gross_amount); }
      var c = commissionOf(b, data.channels); comm += c.amount; commBasis[c.basis]++;
      var lt = Math.round((t(b.checkin) - t(dateOf(b.created_at))) / DAY);
      if (isFinite(lt) && lt >= 0) (/proxy/.test(b.created_basis || '') ? proxyLeads : leads).push(lt);
    });

    var arrivals = all.filter(function (b) { return OCCUPYING.indexOf(b.status) >= 0 && b.checkin >= from && b.checkin <= to; });
    var arrNights = arrivals.reduce(function (s, b) { return s + num(b.nights || Math.round((t(b.checkout) - t(b.checkin)) / DAY)); }, 0);

    var cash = 0, refunds = 0;
    var inScope = {}; all.forEach(function (b) { inScope[b.booking_id] = true; });
    (data.payments || []).forEach(function (p) {
      if (!inScope[p.booking_id] || !p.date || p.date < from || p.date > to) return;
      if (p.type === 'refund') refunds += num(p.amount); else cash += num(p.amount);
    });

    var receivable = 0, receivableN = 0;
    all.forEach(function (b) {
      if (['confirmed', 'no_show'].indexOf(b.status) < 0 || !has(b.gross_amount)) return;
      var x = pay[b.booking_id] || { paid: 0, refunded: 0 };
      var due = num(b.gross_amount) - num(b.discount) + num(b.retained_amount) - x.paid + x.refunded;
      if (due > 0.5) { receivable += due; receivableN++; }
    });

    var retained = all.filter(function (b) { return ['cancelled', 'no_show'].indexOf(b.status) >= 0 && b.checkin >= from && b.checkin <= to; })
      .reduce(function (s, b) { return s + num(b.retained_amount); }, 0);

    function avg(a) { return a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : null; }
    function median(a) { if (!a.length) return null; var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }

    return {
      from: from, to: to, days: days(from, to),
      available_nights: avail, occupied_nights: occ,
      occupancy: avail ? occ / avail : null,
      net_accommodation_revenue: rev,
      revenue_after_commission: rev - com,
      adr: occ ? rev / occ : null,
      revpar: avail ? rev / avail : null,
      arrivals: arrivals.length, alos: arrivals.length ? arrNights / arrivals.length : null,
      bookings_made: counted.length,
      confirmed_bookings: counted.filter(function (b) { return b.status === 'confirmed'; }).length,
      gross_booking_value: gbv, confirmed_booking_value: cbv,
      avg_booking_value: counted.length ? gbv / counted.length : null,
      cancellation_rate: counted.length ? cancelled / counted.length : null, cancelled: cancelled,
      no_show_rate: counted.length ? noshow / counted.length : null,
      lead_time_avg: avg(leads), lead_time_median: median(leads), lead_time_n: leads.length,
      lead_time_proxy_avg: avg(proxyLeads), lead_time_proxy_n: proxyLeads.length,
      direct_share_count: counted.length ? directN / counted.length : null,
      direct_share_value: gbv ? directV / gbv : null,
      commission_cost: comm, commission_basis: commBasis,
      cash_collected: cash, refunds: refunds,
      outstanding_receivables: receivable, outstanding_bookings: receivableN,
      retained_fees: retained,
      contribution_margin: null, contribution_margin_note: 'Needs operating costs (Financial Intelligence, phase 8).',
      website_conversion: null, website_conversion_note: 'Needs GA4 reporting connection (phase 6).',
      quality: { nights_without_amount: missingAmtNights, unknown_property: all.filter(function (b) { return !b.property_id; }).length },
    };
  }

  /** Previous period of the same length, and the same dates one year earlier. */
  function previous(from, to) { var n = days(from, to); return { from: addDays(from, -n), to: addDays(from, -1) }; }
  function lastYear(from, to) {
    function y(d) { var p = d.split('-'); var s = (Number(p[0]) - 1) + '-' + p[1] + '-' + p[2]; return p[1] === '02' && p[2] === '29' ? (Number(p[0]) - 1) + '-02-28' : s; }
    return { from: y(from), to: y(to) };
  }

  /** Named date ranges (IST calendar). */
  function range(name, today) {
    var d = today, p = d.split('-'), y = Number(p[0]), m = Number(p[1]);
    function pad(n) { return ('0' + n).slice(-2); }
    function monthEnd(yy, mm) { return iso(Date.UTC(yy, mm, 0)); }
    switch (name) {
      case 'today': return { from: d, to: d };
      case 'yesterday': return { from: addDays(d, -1), to: addDays(d, -1) };
      case 'last7': return { from: addDays(d, -6), to: d };
      case 'last30': return { from: addDays(d, -29), to: d };
      case 'this_month': return { from: y + '-' + pad(m) + '-01', to: d };
      case 'prev_month': { var pm = m === 1 ? 12 : m - 1, py = m === 1 ? y - 1 : y; return { from: py + '-' + pad(pm) + '-01', to: monthEnd(py, pm) }; }
      case 'qtd': { var qm = Math.floor((m - 1) / 3) * 3 + 1; return { from: y + '-' + pad(qm) + '-01', to: d }; }
      case 'ytd': return { from: y + '-01-01', to: d };
      case 'last12m': return { from: addDays(lastYear(d, d).from, 1), to: d };
      case 'next30': return { from: d, to: addDays(d, 29) };
      case 'next90': return { from: d, to: addDays(d, 89) };
      default: return { from: addDays(d, -29), to: d };
    }
  }

  /** Bucket key for a date: 'day' | 'week' (Monday start) | 'month' | 'quarter' | 'year' */
  function bucket(d, g) {
    if (g === 'day') return d;
    if (g === 'week') { var w = (weekday(d) + 6) % 7; return addDays(d, -w); }
    if (g === 'month') return d.slice(0, 7);
    if (g === 'quarter') return d.slice(0, 4) + '-Q' + (Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1);
    return d.slice(0, 4);
  }
  function bucketList(from, to, g) {
    var out = [], seen = {};
    for (var d = from; d <= to; d = addDays(d, 1)) { var k = bucket(d, g); if (!seen[k]) { seen[k] = 1; out.push(k); } }
    return out;
  }

  /** Time series for charts. kind: 'stay' (revenue, occupied/available nights, adr, occupancy) or 'made' (bookings, value, cancelled). */
  function series(data, from, to, g, f) {
    var keys = bucketList(from, to, g), o = {};
    keys.forEach(function (k) { o[k] = { key: k, revenue: 0, occupied: 0, available: 0, bookings: 0, value: 0, cancelled: 0, direct: 0, ota: 0, other: 0 }; });
    for (var d = from; d <= to; d = addDays(d, 1)) o[bucket(d, g)].available += available(data, d, d, f);
    nights(data, from, to, f).forEach(function (x) { var r = o[bucket(x.date, g)]; r.revenue += x.revenue; r.occupied++; });
    scope(data, f).forEach(function (b) {
      var d = dateOf(b.created_at); if (!d || d < from || d > to || COUNTED.indexOf(b.status) < 0) return;
      var r = o[bucket(d, g)]; r.bookings++; r.value += num(b.gross_amount); if (b.status === 'cancelled') r.cancelled++;
      var kind = isDirect(b.channel, data.channels) ? 'direct' : /^(Booking\.com|Airbnb|MakeMyTrip|Goibibo|Agoda)$/.test(b.channel) ? 'ota' : 'other';
      r[kind]++;
    });
    return keys.map(function (k) { var r = o[k]; r.occupancy = r.available ? r.occupied / r.available : null; r.adr = r.occupied ? r.revenue / r.occupied : null; return r; });
  }

  /** Breakdown of bookings made in the period by a field (channel, property_id, acquisition_source…). */
  function breakdown(data, from, to, field, f) {
    var o = {};
    scope(data, f).forEach(function (b) {
      var d = dateOf(b.created_at); if (!d || d < from || d > to || COUNTED.indexOf(b.status) < 0) return;
      var k = b[field] || '(not recorded)', r = o[k] || (o[k] = { key: k, bookings: 0, value: 0, cancelled: 0, nights: 0, commission: 0, commission_unknown: 0 });
      r.bookings++; r.value += num(b.gross_amount); r.nights += num(b.nights); if (b.status === 'cancelled') r.cancelled++;
      var c = commissionOf(b, data.channels); r.commission += c.amount; if (c.basis === 'unknown') r.commission_unknown++;
    });
    return Object.keys(o).map(function (k) { return o[k]; }).sort(function (a, b) { return b.value - a.value || b.bookings - a.bookings; });
  }

  /** Stay-basis performance per villa. */
  function byProperty(data, from, to) {
    return activeProps(data, {}).map(function (p) {
      var m = compute(data, from, to, { property: p.property_id });
      return { property_id: p.property_id, name: p.name, available: m.available_nights, occupied: m.occupied_nights, occupancy: m.occupancy, revenue: m.net_accommodation_revenue, adr: m.adr, revpar: m.revpar, arrivals: m.arrivals };
    });
  }

  /** Histogram helper: values into labelled bins [[label, min, max], …]. */
  function histogram(values, bins) {
    return bins.map(function (b) { return { label: b[0], count: values.filter(function (v) { return v >= b[1] && v <= b[2]; }).length }; });
  }
  function leadTimes(data, from, to, f) {
    var out = { real: [], proxy: [] };
    scope(data, f).forEach(function (b) {
      var d = dateOf(b.created_at); if (!d || d < from || d > to || COUNTED.indexOf(b.status) < 0) return;
      var lt = Math.round((t(b.checkin) - t(d)) / DAY); if (!(lt >= 0)) return;
      (/proxy/.test(b.created_basis || '') ? out.proxy : out.real).push(lt);
    });
    return out;
  }
  function stayLengths(data, from, to, f) {
    return scope(data, f).filter(function (b) { return OCCUPYING.indexOf(b.status) >= 0 && b.checkin >= from && b.checkin <= to; }).map(function (b) { return num(b.nights); });
  }
  /** Weekend = Friday and Saturday nights. */
  function weekendSplit(data, from, to, f) {
    var r = { weekend: { occupied: 0, available: 0, revenue: 0 }, weekday: { occupied: 0, available: 0, revenue: 0 } };
    for (var d = from; d <= to; d = addDays(d, 1)) { var k = [5, 6].indexOf(weekday(d)) >= 0 ? 'weekend' : 'weekday'; r[k].available += available(data, d, d, f); }
    nights(data, from, to, f).forEach(function (x) { var k = [5, 6].indexOf(weekday(x.date)) >= 0 ? 'weekend' : 'weekday'; r[k].occupied++; r[k].revenue += x.revenue; });
    ['weekend', 'weekday'].forEach(function (k) { var x = r[k]; x.occupancy = x.available ? x.occupied / x.available : null; x.adr = x.occupied ? x.revenue / x.occupied : null; });
    return r;
  }
  function change(cur, prev) {
    if (cur == null || prev == null) return null;
    return { abs: cur - prev, pct: prev ? (cur - prev) / Math.abs(prev) : null };
  }

  // ---------------- pricing time model (Live Pricing Desk): defaults only, every value is overridable in Settings ----------------
  // Night D = check-in 10:30 on D to check-out 09:30 on D+1. Booking-time slots (IST) split the day before and on the night.
  var NIGHT = { checkin: '10:30', checkout: '09:30' };
  var SLOTS = [   // [id, from, to (exclusive), label]
    ['S1', '00:00', '10:30', 'Night & morning'], ['S2', '10:30', '16:00', 'Day'], ['S3', '16:00', '20:00', 'Evening'], ['S4', '20:00', '24:00', 'Late evening'],
  ];
  var LEAD_BANDS = [   // [id, from days, to days (inclusive), label]
    ['L0', 0, 0, 'Tonight'], ['L1', 1, 3, '1–3 days'], ['L2', 4, 14, '4–14 days'], ['L3', 15, 45, '15–45 days'], ['L4', 46, 90, '46–90 days'],
  ];
  function minutes(hm) { var p = String(hm).split(':'); return Number(p[0]) * 60 + Number(p[1] || 0); }
  /** Slot for an IST time "HH:MM" (or minutes after midnight), using the given slot table (default SLOTS). */
  function slotAt(hm, slots) {
    var m = typeof hm === 'number' ? hm : minutes(hm), list = slots || SLOTS;
    for (var i = 0; i < list.length; i++) if (m >= minutes(list[i][1]) && m < minutes(list[i][2])) return { id: list[i][0], from: list[i][1], to: list[i][2], label: list[i][3], index: i };
    return { id: list[list.length - 1][0], from: list[list.length - 1][1], to: list[list.length - 1][2], label: list[list.length - 1][3], index: list.length - 1 };
  }
  /** Lead-time band for a number of days before the night. */
  function leadBand(daysAhead, bands) {
    var list = bands || LEAD_BANDS, d = Math.max(0, Math.round(daysAhead));
    for (var i = 0; i < list.length; i++) if (d >= list[i][1] && d <= list[i][2]) return { id: list[i][0], label: list[i][3], index: i };
    return { id: list[list.length - 1][0], label: list[list.length - 1][3], index: list.length - 1 };
  }

  // ---------------------------------------------------------------- OTA earnings (what reaches AP Villas from a channel price) ----------------
  /**
   * Earnings model for one channel: the steps an OTA takes between the price on the extranet and the payout.
   *   discount_pct   hotel-funded discounts always on (basic promotion, member deal…), % of the price
   *   promos         [{ name, pct, from, to, weekdays[] }] dated or weekday promotions, added to discount_pct on the nights they cover
   *   price_includes_gst + room_gst_pct   the price already contains room GST (then GST is taken out before commission)
   *   commission_pct  % of the price after discounts (and after room GST when it is included)
   *   gst_on_commission_pct  GST the OTA charges on its commission (18 % in India)
   *   tcs_pct, tds_pct       tax collected / deducted by the OTA on the same base (claimable later, but not in the payout)
   *   fixed_fee      ₹ per booking (payment or service fee), optional
   * Linear in the price, so keepFactor() converts both ways (net ⇄ channel price).
   */
  function earnModel(m) {
    m = m || {}; var n = function (v, lo, hi, d) { var x = Number(v); return isFinite(x) && String(v) !== '' && v !== null ? Math.max(lo, Math.min(hi, x)) : d; };
    return { discount_pct: n(m.discount_pct, 0, 90, 0), commission_pct: n(m.commission_pct, 0, 60, 15), gst_on_commission_pct: n(m.gst_on_commission_pct, 0, 28, 18),
      tcs_pct: n(m.tcs_pct, 0, 5, 0), tds_pct: n(m.tds_pct, 0, 5, 0.1), price_includes_gst: m.price_includes_gst === true || m.price_includes_gst === 'yes', room_gst_pct: n(m.room_gst_pct, 0, 28, 5),
      fixed_fee: n(m.fixed_fee, 0, 5000, 0), promos: (Array.isArray(m.promos) ? m.promos : []).filter(function (p) { return p && Number(p.pct) > 0; }).slice(0, 20).map(function (p) {
        return { name: String(p.name || 'Promotion').slice(0, 60), pct: n(p.pct, 0, 90, 0), from: p.from || '', to: p.to || '', weekdays: Array.isArray(p.weekdays) ? p.weekdays.map(Number).filter(function (d) { return d >= 0 && d <= 6; }) : [] };
      }), source: String(m.source || '').slice(0, 120), updated_at: m.updated_at || '' };
  }
  /** Promotions that apply to one night (date YYYY-MM-DD; no date = only the always-on discount). */
  function promosOn(m, date) {
    return (m.promos || []).filter(function (p) {
      if (!date) return false;
      if (p.from && date < p.from) return false; if (p.to && date > p.to) return false;
      if (p.weekdays && p.weekdays.length && p.weekdays.indexOf(new Date(date + 'T00:00:00Z').getUTCDay()) < 0) return false;
      return true;
    });
  }
  /** Step-by-step earnings for a channel price on one night: discount → GST out (if included) → commission + its GST → TCS/TDS → you keep. */
  function otaEarn(model, price, date) {
    var m = earnModel(model), p = Math.max(0, num(price)), on = promosOn(m, date);
    var dPct = Math.min(90, m.discount_pct + on.reduce(function (s, x) { return s + x.pct; }, 0));
    var discount = p * dPct / 100, after = p - discount;
    var base = m.price_includes_gst ? after / (1 + m.room_gst_pct / 100) : after, roomGst = after - base;
    var commission = base * m.commission_pct / 100, gstC = commission * m.gst_on_commission_pct / 100, tcs = base * m.tcs_pct / 100, tds = base * m.tds_pct / 100;
    var keep = base - commission - gstC - tcs - tds - (p > 0 ? m.fixed_fee : 0), r = function (x) { return Math.round(x); };
    return { price: r(p), discount_pct: Math.round(dPct * 10) / 10, discount: r(discount), promos: on.map(function (x) { return x.name + ' ' + x.pct + '%'; }), after_discount: r(after), room_gst: r(roomGst),
      commission: r(commission), gst_on_commission: r(gstC), tcs: r(tcs), tds: r(tds), fixed_fee: p > 0 ? m.fixed_fee : 0, keep: r(keep), keep_pct: p ? Math.round(keep / p * 1000) / 10 : 0 };
  }
  /** Share of the channel price that reaches you on that night (fixed fee ignored: it does not scale with price). */
  function keepFactor(model, date) {
    var m = earnModel(model), on = promosOn(m, date), dPct = Math.min(90, m.discount_pct + on.reduce(function (s, x) { return s + x.pct; }, 0));
    var f = (1 - dPct / 100) / (m.price_includes_gst ? 1 + m.room_gst_pct / 100 : 1) * (1 - m.commission_pct / 100 * (1 + m.gst_on_commission_pct / 100) - m.tcs_pct / 100 - m.tds_pct / 100);
    return Math.max(0.05, f);
  }
  /** Channel price needed to keep `net` on that night. */
  function priceForKeep(model, net, date) { var m = earnModel(model); return (Math.max(0, num(net)) + m.fixed_fee) / keepFactor(m, date); }
  /**
   * Calibrate from one real booking statement: price on the channel and the payout you received (others optional:
   * discount, commission, gst_on_commission, tcs, tds in ₹). Known amounts set their own %; whatever is still unexplained
   * becomes the discount (the usual reason a payout is lower than expected).
   */
  function calibrateEarn(model, s) {
    var m = earnModel(model), P = num(s.price), pay = num(s.payout); if (!(P > 0) || !(pay > 0) || pay >= P) return { error: 'Enter the channel price and a payout lower than it.' };
    var out = JSON.parse(JSON.stringify(m)), after;
    if (has(s.discount)) out.discount_pct = Math.round(num(s.discount) / P * 1000) / 10;
    after = P * (1 - out.discount_pct / 100);
    var base = out.price_includes_gst ? after / (1 + out.room_gst_pct / 100) : after;
    if (has(s.commission) && base > 0) out.commission_pct = Math.round(num(s.commission) / base * 1000) / 10;
    if (has(s.gst_on_commission) && has(s.commission) && num(s.commission) > 0) out.gst_on_commission_pct = Math.round(num(s.gst_on_commission) / num(s.commission) * 100);
    if (has(s.tcs) && base > 0) out.tcs_pct = Math.round(num(s.tcs) / base * 10000) / 100;
    if (has(s.tds) && base > 0) out.tds_pct = Math.round(num(s.tds) / base * 10000) / 100;
    if (!has(s.discount)) {   // solve the discount so this price gives exactly this payout
      var mult = (1 / (out.price_includes_gst ? 1 + out.room_gst_pct / 100 : 1)) * (1 - out.commission_pct / 100 * (1 + out.gst_on_commission_pct / 100) - out.tcs_pct / 100 - out.tds_pct / 100);
      var d = 1 - (pay + out.fixed_fee) / (P * mult);
      if (d < 0) {   // payout higher than the fees allow: the commission must be lower than set
        out.discount_pct = 0;
        var c = (1 - out.tcs_pct / 100 - out.tds_pct / 100 - (pay + out.fixed_fee) / (P / (out.price_includes_gst ? 1 + out.room_gst_pct / 100 : 1))) / (1 + out.gst_on_commission_pct / 100);
        out.commission_pct = Math.max(0, Math.round(c * 1000) / 10);
      } else out.discount_pct = Math.round(d * 1000) / 10;
    }
    out = earnModel(out);
    var check = otaEarn(out, P, '');
    return { model: out, check: check, diff: check.keep - pay };
  }
  /** What the ledger says about fees on one channel: bookings with the discount / commission filled in. */
  function feeStats(data, channelNames, from) {
    var rows = (data.bookings || []).filter(function (b) { return channelNames.indexOf(b.channel) >= 0 && b.status !== 'void' && b.status !== 'cancelled' && has(b.gross_amount) && num(b.gross_amount) > 0 && (!from || String(b.checkin) >= from); });
    var withFees = rows.filter(function (b) { return num(b.commission) > 0 || num(b.discount) > 0; });
    var g = 0, d = 0, t = 0, c = 0; withFees.forEach(function (b) { g += num(b.gross_amount); d += num(b.discount); t += num(b.taxes); c += num(b.commission); });
    return { bookings: rows.length, with_fees: withFees.length, discount_pct: g ? Math.round(d / g * 1000) / 10 : null, commission_pct: g - d - t > 0 ? Math.round(c / (g - d - t) * 1000) / 10 : null,
      keep_pct: g ? Math.round((g - d - t - c) / g * 1000) / 10 : null, avg_night: rows.length ? Math.round(rows.reduce(function (s, b) { return s + num(b.gross_amount); }, 0) / Math.max(1, rows.reduce(function (s, b) { return s + Math.max(1, num(b.nights)); }, 0))) : null };
  }


  // ---------------------------------------------------------------- leads: follow-up rules and the dates being discussed ----------------
  // One set of rules for the portal (suggested date while typing) and the Apps Script (what is saved and what the reminder emails say).
  var LEAD_OPEN = ['new', 'contacted', 'quoted', 'negotiating'];
  var LEAD_OUTCOMES = [
    ['no_answer', 'No answer / busy'], ['call_back', 'Asked me to call back'], ['interested', 'Interested, wants details'], ['quoted', 'Sent the price'],
    ['negotiating', 'Negotiating the price'], ['thinking', 'Will confirm / asking family'], ['booked', 'Booked!'], ['not_interested', 'Not interested / lost'], ['note', 'Just a note']];
  var LEAD_REASONS = ['Price too high', 'Dates not available', 'Booked another hotel', 'Trip cancelled or postponed', 'No reply', 'Wanted a different location', 'Group too big or too small', 'Just checking prices', 'Other'];
  var WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  var MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  /** A follow-up day written in a call note ("call tomorrow", "kal", "parso", "next week", "in 3 days", "on friday", "20 dec", "20/12"), or ''. */
  function noteDate(note, today) {
    var s = String(note || '').toLowerCase(), m;
    if (/\b(day after tomorrow|parso|parson)\b/.test(s)) return addDays(today, 2);
    if (/\b(tomorrow|tmrw|kal)\b/.test(s)) return addDays(today, 1);
    if (/\b(today|tonight|this evening|aaj|shaam)\b/.test(s) && /\b(call|ring|back|phone|baat|confirm)\b/.test(s)) return today;
    if ((m = s.match(/\b(?:in|after)\s+(\d{1,2})\s*(?:days?|din)\b/)) || (m = s.match(/\b(\d{1,2})\s*(?:days?|din)\s*(?:baad|later|me|mein)\b/))) return addDays(today, Math.min(60, Number(m[1])));
    if (/\bnext week\b|\bagle hafte\b/.test(s)) return addDays(today, 7);
    if ((m = s.match(/\b(\d{1,2})\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/)) || (m = s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})\b/))) {
      var dd = /\d/.test(m[1]) ? Number(m[1]) : Number(m[2]), mm = MONTHS.indexOf(/\d/.test(m[1]) ? m[2] : m[1]) + 1;
      return futureDate(today, mm, dd);
    }
    if ((m = s.match(/\b(\d{1,2})[\/\-.](\d{1,2})\b(?!\s*(?:people|guests|adults|pax|persons|log|rooms|nights|bhk))/)) && Number(m[2]) >= 1 && Number(m[2]) <= 12) return futureDate(today, Number(m[2]), Number(m[1]));
    for (var i = 0; i < 7; i++) if (new RegExp('\\b(on |this |next )?' + WEEKDAYS[i] + '\\b').test(s)) { var w = (i - weekday(today) + 7) % 7 || 7; return addDays(today, w); }
    return '';
  }
  function niceDay(d) { var w = WEEKDAYS[weekday(d)]; return w.charAt(0).toUpperCase() + w.slice(1, 3) + ' ' + Number(d.slice(8, 10)) + ' ' + MONTHS[Number(d.slice(5, 7)) - 1].replace(/^./, function (c) { return c.toUpperCase(); }); }
  function futureDate(today, mm, dd) {
    if (!(mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31)) return '';
    var y = Number(today.slice(0, 4)), d = y + '-' + ('0' + mm).slice(-2) + '-' + ('0' + dd).slice(-2);
    if (d < today) d = (y + 1) + d.slice(4);
    return iso(t(d)) === d ? d : '';
  }
  /**
   * After a call: the new stage, the next follow-up date and why. lead = the enquiry before the call; o = { outcome, note, next_followup (owner's own date wins) }.
   * Rules: a note's day ("call Friday") beats the default; never later than the night before check-in; close to check-in means today.
   */
  function leadNext(lead, o, today) {
    lead = lead || {}; o = o || {};
    var out = { stage: lead.stage || 'new', attempts: num(lead.attempts), date: '', why: '' }, oc = o.outcome || 'note';
    var daysLeft = lead.checkin ? Math.round((t(lead.checkin) - t(today)) / DAY) : null, soon = daysLeft != null && daysLeft <= 3;
    if (oc === 'no_answer') out.attempts++; else if (oc !== 'note') out.attempts = 0;
    var def = 1, why = '';
    if (oc === 'booked') { out.stage = 'won'; out.why = 'Converted'; return out; }
    if (oc === 'not_interested') { out.stage = 'lost'; out.why = 'Closed'; return out; }
    if (oc === 'no_answer') {
      if (out.attempts >= 3) { out.stage = 'cold'; def = 7; why = 'No answer 3 times in a row: moved to cold, one more try in a week'; }
      else { def = soon ? 0 : 1; why = 'No answer (try ' + out.attempts + ' of 3): call again ' + (def ? 'tomorrow' : 'today'); }
    } else if (oc === 'call_back') { def = 1; why = 'They asked for a call back'; if (['new', 'cold'].indexOf(out.stage) >= 0) out.stage = 'contacted'; }
    else if (oc === 'interested') { def = soon ? 0 : 1; why = 'Interested: send the price and call to close'; if (['new', 'cold'].indexOf(out.stage) >= 0) out.stage = 'contacted'; }
    else if (oc === 'quoted') { def = soon ? 0 : 1; why = 'Price sent: quotes go cold after a day, check if they have questions'; if (['won', 'lost'].indexOf(out.stage) < 0) out.stage = 'quoted'; }
    else if (oc === 'negotiating') { def = soon ? 0 : 1; why = 'Negotiating: come back with your best price inside your floor'; if (['won', 'lost'].indexOf(out.stage) < 0) out.stage = 'negotiating'; }
    else if (oc === 'thinking') { def = soon ? 0 : (daysLeft != null && daysLeft <= 10 ? 1 : 2); why = 'Deciding with family: a gentle nudge before they book elsewhere'; if (['new', 'cold'].indexOf(out.stage) >= 0) out.stage = 'contacted'; }
    else { def = lead.next_followup && lead.next_followup >= today ? null : 1; why = 'Note added'; }
    var picked = o.next_followup ? String(o.next_followup).slice(0, 10) : '', fromNote = picked ? '' : noteDate(o.note, today);
    var date = picked || fromNote || (def == null ? lead.next_followup : addDays(today, def));
    if (picked) why = 'Date you chose'; else if (fromNote) why = 'From your note: ' + (fromNote === today ? 'today' : fromNote === addDays(today, 1) ? 'tomorrow' : niceDay(fromNote));
    if (lead.checkin && daysLeft != null && daysLeft >= 0 && date && date >= lead.checkin) { date = daysLeft >= 1 ? addDays(lead.checkin, -1) : today; why += ' (moved before check-in ' + lead.checkin + ')'; }
    if (date && date < today) date = today;
    out.date = date || ''; out.why = why;
    return out;
  }
  /** Hot / warm / cold for an open enquiry, with the reason. */
  function leadHeat(lead, today) {
    if (LEAD_OPEN.indexOf(lead.stage) < 0) return { heat: lead.stage === 'cold' ? 'cold' : '', why: '' };
    var daysLeft = lead.checkin ? Math.round((t(lead.checkin) - t(today)) / DAY) : null, quiet = lead.last_contact ? Math.round((t(today) - t(dateOf(lead.last_contact))) / DAY) : null;
    if (daysLeft != null && daysLeft < 0) return { heat: 'cold', why: 'stay dates have passed' };
    if (num(lead.attempts) >= 2) return { heat: 'cold', why: num(lead.attempts) + ' calls not answered' };
    if (quiet != null && quiet >= 7) return { heat: 'cold', why: 'no contact for ' + quiet + ' days' };
    if (lead.stage === 'negotiating') return { heat: 'hot', why: 'negotiating' };
    if (lead.stage === 'quoted' && daysLeft != null && daysLeft <= 14) return { heat: 'hot', why: 'quoted, arrives in ' + daysLeft + ' days' };
    if (['interested', 'thinking', 'call_back'].indexOf(lead.last_outcome) >= 0 && daysLeft != null && daysLeft <= 7) return { heat: 'hot', why: 'interested, arrives in ' + daysLeft + ' days' };
    return { heat: 'warm', why: '' };
  }
  /**
   * The nights a lead asks about: per villa, night by night (units, sold, free, closed), and every booking on those nights.
   * ari = Channel Manager InventoryCalendar rows (villa = property_id); bookings that hold a night: confirmed + tentative (as the Channel Manager counts them).
   */
  function stayWindow(data, checkin, nightsN, ari) {
    var n = Math.max(1, Math.min(30, Math.round(num(nightsN)) || 1)), out = { from: checkin || '', checkout: checkin ? addDays(checkin, n) : '', nights: n, villas: [], bookings: [] };
    if (!checkin) return out;
    var A = {}; (ari || []).forEach(function (r) { A[r.villa + '|' + String(r.date).slice(0, 10)] = r; });
    var holds = (data.bookings || []).filter(function (b) { return ['confirmed', 'tentative'].indexOf(b.status) >= 0 && b.checkin && b.checkout && b.checkin < out.checkout && b.checkout > checkin; });
    activeProps(data).forEach(function (p) {
      var base = Math.max(1, Math.round(num(p.units)) || 1), v = { property_id: p.property_id, name: p.name || p.property_id, sleeps: num(p.sleeps) || null, nights: [], free_all: true, free_some: false };
      for (var i = 0; i < n; i++) {
        var d = addDays(checkin, i), a = A[p.property_id + '|' + d] || {}, units = has(a.units) ? Math.max(0, Math.round(num(a.units))) : base;
        var sold = holds.filter(function (b) { return b.property_id === p.property_id && b.checkin <= d && b.checkout > d; }).length;
        var blocked = (data.blocks || []).some(function (bl) { return bl.property_id === p.property_id && String(bl.start).slice(0, 10) <= d && String(bl.end).slice(0, 10) > d; });
        var closed = a.closed === 'yes' || a.stop_sell === 'yes', free = blocked || closed ? 0 : Math.max(0, units - sold);
        v.nights.push({ date: d, units: units, sold: sold, free: free, blocked: blocked, closed: closed, price: has(a.price_net) ? num(a.price_net) : null });
        if (!free) v.free_all = false; else v.free_some = true;
      }
      out.villas.push(v);
    });
    out.bookings = holds.map(function (b) { return { booking_id: b.booking_id, property_id: b.property_id, guest_name: b.guest_name, channel: b.channel, checkin: b.checkin, checkout: b.checkout, status: b.status }; })
      .sort(function (a, b) { return String(a.checkin).localeCompare(String(b.checkin)); });
    return out;
  }

  return {
    earnModel: earnModel, otaEarn: otaEarn, keepFactor: keepFactor, priceForKeep: priceForKeep, calibrateEarn: calibrateEarn, feeStats: feeStats, promosOn: promosOn,
    DEFINITIONS: DEFINITIONS, OCCUPYING: OCCUPYING, COUNTED: COUNTED,
    compute: compute, previous: previous, lastYear: lastYear, range: range, series: series, breakdown: breakdown, byProperty: byProperty,
    nights: nights, available: available, commissionOf: commissionOf, paymentsBy: paymentsBy, isDirect: isDirect, netAmount: netAmount,
    histogram: histogram, leadTimes: leadTimes, stayLengths: stayLengths, weekendSplit: weekendSplit, change: change,
    addDays: addDays, days: days, bucket: bucket, bucketList: bucketList, num: num, has: has, dateOf: dateOf,
    LEAD_OPEN: LEAD_OPEN, LEAD_OUTCOMES: LEAD_OUTCOMES, LEAD_REASONS: LEAD_REASONS, noteDate: noteDate, leadNext: leadNext, leadHeat: leadHeat, stayWindow: stayWindow,
    NIGHT: NIGHT, SLOTS: SLOTS, LEAD_BANDS: LEAD_BANDS, slotAt: slotAt, leadBand: leadBand, minutes: minutes,
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = FoMetrics;
