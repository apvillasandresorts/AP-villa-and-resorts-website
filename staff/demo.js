/**
 * AP Villas staff app · demo mode (/staff/?demo=1). Fictional sample guests, answers made up on the phone, nothing is sent or saved.
 * Lets the owner and new staff see every screen before the real server is set up.
 */
(function () {
  'use strict';
  var td = new Date(Date.now() + 330 * 6e4).toISOString().slice(0, 10);
  function add(n) { return new Date(Date.parse(td + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
  function now() { return new Date().toISOString(); }
  var places = [
    { key: 'divinestay', villa: 'divinestay', unit: '', name: 'Divinestay', need: { room: 3, bathroom: 1, kitchen: 1 } },
    { key: 'ap-suite', villa: 'ap-suite', unit: '', name: 'AP Suite', need: { room: 2, bathroom: 1, kitchen: 1 } },
    { key: 'om-shanti-stay', villa: 'om-shanti-stay', unit: '', name: 'Om Shanti Stay', need: { room: 2, bathroom: 1, kitchen: 1 } },
    { key: 'villa-aranya', villa: 'villa-aranya', unit: '', name: 'Villa Aranya', need: { room: 3, bathroom: 1, kitchen: 1 } },
    { key: 'rudrangan-suites|classic', villa: 'rudrangan-suites', unit: 'classic', name: 'Rudrangan Suites · Classic', need: { room: 2, bathroom: 2, kitchen: 1 } },
    { key: 'rudrangan-suites|deluxe', villa: 'rudrangan-suites', unit: 'deluxe', name: 'Rudrangan Suites · Deluxe', need: { room: 2, bathroom: 2, kitchen: 1 } },
    { key: 'rudrangan-suites|supreme', villa: 'rudrangan-suites', unit: 'supreme', name: 'Rudrangan Suites · Supreme', need: { room: 2, bathroom: 2, kitchen: 1 } },
  ];
  function bk(id, place, guest, ci, co, ad, ch, collect, phone, extra) {
    var p = places.filter(function (x) { return x.key === place; })[0];
    return Object.assign({ id: id, ref: id, villa: p.villa, villa_name: p.name.split(' · ')[0], unit: p.unit, unit_name: p.unit ? p.name.split(' · ')[1] + ' Suite' : '', place: place, guest: guest, checkin: ci, checkout: co,
      nights: Math.round((Date.parse(co) - Date.parse(ci)) / 864e5), adults: ad, children: 0, tentative: false, channel: ch, collect: collect, bills_due: 0, phone: phone, phone_from: add(-1), arrived: '', left: '' }, extra || {});
  }
  var D = {
    ok: true, today: td, server_time: now(), ai: true,
    staff: { login_id: '9000000000', name: 'रमेश (डेमो)', phone: '+91 90000 00000', lang: 'hi', property_ids: 'all', status: 'active' },
    places: places,
    bookings: [
      bk('DEMO-1', 'rudrangan-suites|classic', 'Sample Guest Sharma', td, add(2), 6, 'Direct · WhatsApp', { state: 'due', amount: 5400 }, '9000000001'),
      bk('DEMO-2', 'ap-suite', 'Sample Guest Iyer', add(-1), add(1), 3, 'Booking.com', { state: 'online', amount: 0 }, '9000000002', { arrived: add(-1) + 'T13:20:00+05:30', bills_due: 257 }),
      bk('DEMO-3', 'divinestay', 'Sample Guest Patel', add(-2), td, 7, 'Airbnb', { state: 'paid', amount: 0 }, '9000000003', { arrived: add(-2) + 'T12:05:00+05:30' }),
      bk('DEMO-4', 'villa-aranya', 'Sample Guest Khan', add(1), add(3), 5, 'Direct · Phone', { state: 'due', amount: 3000 }, '9000000004', { children: 2 }),
      bk('DEMO-5', 'om-shanti-stay', 'Sample Guest Rao', add(6), add(8), 4, 'MakeMyTrip', { state: 'ask', amount: 0 }, '', { phone_from: add(5) }),
      bk('DEMO-6', 'rudrangan-suites|supreme', 'Sample Guest Gupta', add(9), add(12), 14, 'Direct · WhatsApp', { state: 'due', amount: 18000 }, '', { phone_from: add(8), tentative: true }),
    ],
    blocks: [{ villa: 'om-shanti-stay', villa_name: 'Om Shanti Stay', start: add(14), end: add(16), reason: 'Painting' }],
    photos: [
      { photo_id: 'P1', place: 'rudrangan-suites|classic', area: 'room', clean: 'clean', score: 94, taken_at: td + 'T09:10:00+05:30', note_hi: '', note_en: '' },
      { photo_id: 'P2', place: 'rudrangan-suites|classic', area: 'room', clean: 'clean', score: 88, taken_at: td + 'T09:12:00+05:30', note_hi: '', note_en: '' },
      { photo_id: 'P3', place: 'rudrangan-suites|classic', area: 'bathroom', clean: 'not_clean', score: 35, taken_at: td + 'T09:14:00+05:30', note_hi: 'वॉशबेसिन पर दाग; इस्तेमाल किया तौलिया', note_en: 'stains on washbasin; used towel' },
      { photo_id: 'P4', place: 'ap-suite', area: 'kitchen', clean: 'clean', score: 91, taken_at: td + 'T08:40:00+05:30', note_hi: '', note_en: '' },
    ],
    bills: [{ bill_id: 'B1', bill_no: 'E-0001', date: td, booking_id: 'DEMO-2', ref: 'DEMO-2', villa: 'ap-suite', place_name: 'AP Suite', guest_name: 'Sample Guest Iyer', phone: '9000000002',
      items: [{ name: 'Indori Poha', name_hi: 'इंदौरी पोहा', qty: 2, rate: 75 }, { name: 'Masala Chai', name_hi: 'मसाला चाय', qty: 3, rate: 39 }], categories: ['dining'], subtotal: 267, discount: 10, total: 257, payment: 'villa', status: 'due', staff_name: 'रमेश (डेमो)' }],
    villas: [],
  };
  var seq = 1, areaTurn = 0;
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function delay(v) { return new Promise(function (res) { setTimeout(function () { res(clone(v)); }, 350); }); }
  window.StaffDemo = {
    api: function (action, b) {
      if (action === 'f.st.home') return delay(D);
      if (action === 'f.st.mark') return delay({ ok: true, at: now() });
      if (action === 'f.st.lang' || action === 'f.st.logout') return delay({ ok: true });
      if (action === 'f.st.pay') {
        if (b.kind === 'bill') { var x = D.bills.filter(function (y) { return y.bill_id === b.bill_id; })[0]; x.status = 'paid'; x.paid_method = b.method === 'upi' ? 'UPI' : 'Cash'; D.bookings.forEach(function (y) { if (y.id === x.booking_id) y.bills_due = Math.max(0, y.bills_due - x.total); }); return delay({ ok: true, bill: x }); }
        var k = D.bookings.filter(function (y) { return y.id === b.booking_id; })[0], left = k.collect.amount - Number(b.amount);
        k.collect = left > 0.5 ? { state: 'due', amount: left } : { state: b.method === 'upi' ? 'online' : 'paid', amount: 0 };
        return delay({ ok: true, collect: k.collect });
      }
      if (action === 'f.st.photo') {
        var have = D.photos.filter(function (p) { return p.place === b.place; }), pl = places.filter(function (p) { return p.key === b.place; })[0], area = 'room';
        ['room', 'bathroom', 'kitchen'].some(function (a) { if (have.filter(function (p) { return p.area === a; }).length < pl.need[a]) { area = a; return true; } return false; });
        areaTurn++;
        var dirty = areaTurn % 4 === 0, ph = { photo_id: 'P' + (100 + areaTurn), place: b.place, area: area, clean: dirty ? 'not_clean' : 'clean', score: dirty ? 40 : 86 + (areaTurn % 3) * 4, taken_at: now(), note_hi: dirty ? 'फ़र्श गीला है' : '', note_en: dirty ? 'floor is wet' : '' };
        D.photos.push(ph); return new Promise(function (res) { setTimeout(function () { res(clone({ ok: true, photo: ph })); }, 1400); });
      }
      if (action === 'f.st.photo.area') { var q = D.photos.filter(function (p) { return p.photo_id === b.photo_id; })[0]; q.area = b.area; return delay({ ok: true, photo: q }); }
      if (action === 'f.st.bill.save') {
        var x2 = b.bill, k2 = D.bookings.filter(function (y) { return y.id === x2.booking_id; })[0], pl2 = k2 ? places.filter(function (p) { return p.key === k2.place; })[0] : places.filter(function (p) { return p.key === x2.place; })[0];
        var sub = x2.items.reduce(function (s, i) { return s + i.qty * i.rate; }, 0); seq++;
        var bill = { bill_id: 'B' + seq, bill_no: 'E-' + ('000' + seq).slice(-4), date: td, booking_id: k2 ? k2.id : '', ref: k2 ? k2.ref : '', place_name: pl2 ? pl2.name : '', guest_name: k2 ? k2.guest : x2.guest_name, phone: k2 ? k2.phone : x2.phone,
          items: x2.items, categories: x2.categories, subtotal: sub, discount: x2.discount, total: sub - x2.discount, payment: x2.payment, method_ref: x2.ref, status: x2.payment === 'cash' || x2.payment === 'upi' ? 'paid' : 'due', staff_name: D.staff.name };
        D.bills.unshift(bill); return delay({ ok: true, bill: bill });
      }
      return delay({ ok: false, error: 'Unknown action.' });
    },
  };
})();
