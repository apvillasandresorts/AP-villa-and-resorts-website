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
  var CK = [['water', 'Drinking water bottles', 'पीने के पानी की बोतलें', 'guest', 2], ['towels', 'Fresh towels', 'साफ़ तौलिये', 'guest', 1], ['linen', 'Fresh bedsheets and pillow covers', 'नई चादर और तकिये के कवर', 'room', 1],
    ['soap', 'Soap', 'साबुन', 'bathroom', 1], ['dispensers', 'Shampoo, body wash, hand wash filled', 'शैम्पू, बॉडी वॉश, हैंड वॉश भरे हुए', 'bathroom', 1], ['toiletries', 'Toiletries kit (toothpaste, comb)', 'टॉयलेटरी किट (टूथपेस्ट, कंघी)', 'guest', 1],
    ['tissue', 'Toilet paper / tissues', 'टॉयलेट पेपर / टिश्यू', 'bathroom', 1], ['dustbin', 'Empty dustbins with new bags', 'डस्टबिन खाली, नई थैली', 'check', 0], ['geyser', 'Hot water, lights, fans, AC and TV remote work', 'गरम पानी, लाइट, पंखे, AC और TV रिमोट चालू', 'check', 0],
    ['wifi_card', 'Wi-Fi and house rules card in the room', 'वाई-फ़ाई और नियम वाला कार्ड कमरे में', 'check', 0]];
  function check(place, guests, done) {
    var p = places.filter(function (x) { return x.key === place; })[0], items = CK.map(function (c, i) { return { id: c[0], qty: c[3] === 'guest' ? c[4] * guests : c[3] === 'room' ? c[4] * p.need.room : c[3] === 'bathroom' ? c[4] * p.need.bathroom : 0, done: i < done ? td + 'T10:00:00+05:30' : '' }; });
    return { total: items.length, done: done, items: items };
  }
  var D = {
    ok: true, today: td, server_time: now(), ai: true,
    staff: { login_id: '9000000000', name: 'रमेश (डेमो)', phone: '+91 90000 00000', lang: 'hi', property_ids: 'all', status: 'active' },
    places: places, checklist: CK.map(function (c) { return { id: c[0], en: c[1], hi: c[2], rule: c[3] }; }),
    bookings: [
      bk('DEMO-1', 'rudrangan-suites|classic', 'Sample Guest Sharma', td, add(2), 6, 'Direct · WhatsApp', { state: 'due', amount: 5400 }, '9000000001', { check: check('rudrangan-suites|classic', 6, 6), bf: [], bf_sent: '', notes: [] }),
      bk('DEMO-2', 'ap-suite', 'Sample Guest Iyer', add(-1), add(1), 3, 'Booking.com', { state: 'online', amount: 0 }, '9000000002', { arrived: add(-1) + 'T13:20:00+05:30', bills_due: 257, check: check('ap-suite', 3, 10), bf_sent: add(-1) + 'T14:00:00+05:30',
        bf: [{ order_id: 'BF-D1', booking_id: 'DEMO-2', date: td, members: 3, tea: 2, coffee: 1, items: ['poha', 'jalebi', 'toast'], extras: [], extras_total: 0, note: 'कम चीनी', status: 'ordered', ordered_at: add(-1) + 'T21:10:00+05:30' },
          { order_id: 'BF-D2', booking_id: 'DEMO-2', date: add(1), members: 3, tea: 3, coffee: 0, items: ['poha', 'samosa'], extras: [], extras_total: 0, note: '', status: 'ordered', ordered_at: td + 'T07:40:00+05:30' }],
        notes: [{ text: 'मेहमान ने सुबह 8 बजे नाश्ता मांगा है', at: add(-1) + 'T19:30:00+05:30', by: 'रमेश (डेमो)' }] }),
      bk('DEMO-3', 'divinestay', 'Sample Guest Patel', add(-2), td, 7, 'Airbnb', { state: 'paid', amount: 0 }, '9000000003', { arrived: add(-2) + 'T12:05:00+05:30' }),
      bk('DEMO-4', 'villa-aranya', 'Sample Guest Khan', add(1), add(3), 5, 'Direct · Phone', { state: 'due', amount: 3000 }, '9000000004', { children: 2, check: check('villa-aranya', 7, 0) }),
      bk('DEMO-5', 'om-shanti-stay', 'Sample Guest Rao', add(6), add(8), 4, 'MakeMyTrip', { state: 'ask', amount: 0 }, '', { phone_from: add(5) }),
      bk('DEMO-7', 'om-shanti-stay', 'Sample Guest Verma', add(-3), add(-1), 4, 'Direct · WhatsApp', { state: 'paid', amount: 0 }, '9000000007', { arrived: add(-3) + 'T12:30:00+05:30', left: add(-1) + 'T10:40:00+05:30' }),
      bk('DEMO-6', 'rudrangan-suites|supreme', 'Sample Guest Gupta', add(9), add(12), 14, 'Direct · WhatsApp', { state: 'due', amount: 18000 }, '', { phone_from: add(8), tentative: true }),
    ],
    issues: [{ issue_id: 'I1', place: 'divinestay', text: 'बाथरूम का नल टपक रहा है', urgent: false, severity: 'medium', category: 'plumbing', date: td, status: 'open' }],
    readiness: [
      { key: 'rudrangan-suites|classic', status: 'correction', cleaning: 'correction', critical: 0, revision: 1, note: 'बाथरूम का बेसिन फिर से साफ़ करें' },
      { key: 'ap-suite', status: 'in_progress', cleaning: 'in_progress', critical: 0, revision: 0 },
      { key: 'om-shanti-stay', status: 'guest_ready', cleaning: 'approved', critical: 0, revision: 1 },
      { key: 'divinestay', status: 'pending', cleaning: 'pending', critical: 0, revision: 0 },
      { key: 'villa-aranya', status: 'pending', cleaning: 'pending', critical: 0, revision: 0 },
    ],
    blocks: [{ villa: 'om-shanti-stay', villa_name: 'Om Shanti Stay', start: add(14), end: add(16), reason: 'Painting' }],
    photos: [
      { photo_id: 'P1', place: 'rudrangan-suites|classic', area: 'room', clean: 'clean', score: 94, taken_at: td + 'T09:10:00+05:30', note_hi: '', note_en: '' },
      { photo_id: 'P2', place: 'rudrangan-suites|classic', area: 'room', clean: 'clean', score: 88, taken_at: td + 'T09:12:00+05:30', note_hi: '', note_en: '' },
      { photo_id: 'P3', place: 'rudrangan-suites|classic', area: 'bathroom', clean: 'not_clean', score: 35, taken_at: td + 'T09:14:00+05:30', checks: 'towels_fresh:n,toiletries:n,toilet_clean:y', match: 52, note_hi: 'वॉशबेसिन पर दाग; इस्तेमाल किया तौलिया', note_en: 'stains on washbasin; used towel' },
      { photo_id: 'P4', place: 'ap-suite', area: 'kitchen', clean: 'clean', score: 91, taken_at: td + 'T08:40:00+05:30', note_hi: '', note_en: '' },
    ],
    bills: [{ bill_id: 'B1', bill_no: 'E-0001', date: td, booking_id: 'DEMO-2', ref: 'DEMO-2', villa: 'ap-suite', place_name: 'AP Suite', guest_name: 'Sample Guest Iyer', phone: '9000000002',
      items: [{ name: 'Indori Poha', name_hi: 'इंदौरी पोहा', qty: 2, rate: 75 }, { name: 'Masala Chai', name_hi: 'मसाला चाय', qty: 3, rate: 39 }], categories: ['dining'], subtotal: 267, discount: 10, total: 257, payment: 'villa', status: 'due', staff_name: 'रमेश (डेमो)' }],
    villas: [],
    bf_menu: { title_en: 'Breakfast menu', title_hi: 'नाश्ते का मेन्यू', note_en: 'Breakfast orders are taken 7 AM to 9 AM. Choose here any time before 9 AM on the morning you want it.', note_hi: 'नाश्ते के ऑर्डर सुबह 7 से 9 बजे तक लिए जाते हैं। जिस सुबह नाश्ता चाहिए, उस दिन सुबह 9 बजे से पहले कभी भी यहाँ चुन लें।', start: '07:00', end: '09:00',
      included: [{ id: 'poha', en: 'Poha', hi: 'पोहा' }, { id: 'samosa', en: 'Samosa', hi: 'समोसा' }, { id: 'jalebi', en: 'Jalebi', hi: 'जलेबी' }, { id: 'toast', en: 'Bread toast', hi: 'ब्रेड टोस्ट' }],
      drinks: [{ id: 'tea', en: 'Tea', hi: 'चाय' }, { id: 'coffee', en: 'Coffee', hi: 'कॉफ़ी' }], extras: [] },
  };
  var seq = 1, areaTurn = 0;
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function delay(v) { return new Promise(function (res) { setTimeout(function () { res(clone(v)); }, 350); }); }
  window.StaffDemo = {
    api: function (action, b) {
      if (action === 'f.st.home') return delay(D);
      if (action === 'f.st.mark') return delay({ ok: true, at: now() });
      if (action === 'f.st.review') { D.bookings.forEach(function (y) { if (y.id === b.booking_id) y.reviewed = true; }); return delay({ ok: true }); }
      if (action === 'f.st.inspect') {
        var pr = places.filter(function (p) { return p.key === b.place; })[0], hv = D.photos.filter(function (p) { return p.place === b.place; }), miss = [];
        ['room', 'bathroom', 'kitchen'].forEach(function (a) { var n = pr.need[a] - hv.filter(function (p) { return p.area === a; }).length; if (n > 0) miss.push(n + ' ' + a); });
        if (miss.length) return delay({ ok: false, code: 'missing', missing: miss });
        var rr = D.readiness.filter(function (r) { return r.key === b.place; })[0]; if (rr) { rr.revision = (rr.revision || 0) + 1; rr.cleaning = 'awaiting'; rr.status = 'awaiting'; rr.note = ''; }
        return delay({ ok: true, inspection: { insp_id: 'INS' + Date.now(), place: b.place, status: 'submitted', revision: rr ? rr.revision : 1 } });
      }
      if (action === 'f.st.issue') { var is = { issue_id: 'I' + Date.now(), place: b.place, text: b.text, urgent: b.severity === 'high' || b.severity === 'critical', severity: b.severity, category: b.category, date: td, status: 'open' }; if (b.severity === 'critical') D.readiness.forEach(function (r) { if (r.key === b.place) { r.critical = 1; r.status = 'maintenance'; } }); D.issues.push(is); return delay({ ok: true, issue: is }); }
      if (action === 'f.st.check') { var kb = D.bookings.filter(function (y) { return y.id === b.booking_id; })[0], ki = kb.check.items.filter(function (i) { return i.id === b.item_id; })[0]; ki.done = b.done ? now() : ''; kb.check.done = kb.check.items.filter(function (i) { return i.done; }).length; return delay({ ok: true, check: kb.check }); }
      if (action === 'f.st.lang' || action === 'f.st.logout') return delay({ ok: true });
      if (action === 'f.st.bf.link') return delay({ ok: true, url: 'https://www.apvillasandresorts.in/breakfast/?demo=1' });
      if (action === 'f.st.bf.status') { var fo = null; D.bookings.forEach(function (y) { (y.bf || []).forEach(function (o) { if (o.order_id === b.order_id) { o.status = b.status; fo = o; } }); }); return delay(fo ? { ok: true, order: fo } : { ok: false, error: 'Order not found.' }); }
      if (action === 'f.st.note') { var nb = D.bookings.filter(function (y) { return y.id === b.booking_id; })[0], nn = { text: b.text, at: now(), by: D.staff.name }; (nb.notes = nb.notes || []).push(nn); return delay({ ok: true, note: nn }); }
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
