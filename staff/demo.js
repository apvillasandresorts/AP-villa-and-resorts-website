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
    money: { today_cash: 2000, today_upi: 3000, with_me: 2000, with_me_count: 1, recent: [
      { id: 'COL-D2', kind: 'stay', booking_id: 'DEMO-3', guest: 'Sample Guest Patel', method: 'Cash', amount: 2000, proof: false, at: td + 'T13:05:00+05:30', by: 'रमेश (डेमो)', cash_status: 'with_staff' },
      { id: 'COL-D1', kind: 'stay', booking_id: 'DEMO-3', guest: 'Sample Guest Patel', method: 'UPI', amount: 3000, proof: true, source: 'camera', at: td + 'T13:04:00+05:30', by: 'रमेश (डेमो)' }] },
    places: places, checklist: CK.map(function (c) { return { id: c[0], en: c[1], hi: c[2], rule: c[3] }; }),
    bookings: [
      bk('DEMO-1', 'rudrangan-suites|classic', 'Sample Guest Sharma', td, add(2), 6, 'Direct · WhatsApp', { state: 'due', amount: 5400 }, '9000000001', { check: check('rudrangan-suites|classic', 6, 6), bf: [], bf_sent: '', notes: [], ids: { eci: 1, staff: 0, bad: 0, check: null } }),
      bk('DEMO-2', 'ap-suite', 'Sample Guest Iyer', add(-1), add(1), 3, 'Booking.com', { state: 'online', amount: 0 }, '9000000002', { arrived: add(-1) + 'T13:20:00+05:30', bills_due: 257, check: check('ap-suite', 3, 10), bf_sent: add(-1) + 'T14:00:00+05:30',
        bf: [{ order_id: 'BF-D1', booking_id: 'DEMO-2', date: td, members: 3, tea: 2, coffee: 1, items: ['poha', 'jalebi', 'toast'], extras: [{ id: 'water-1l', en: 'Water bottle (1 litre)', hi: 'पानी की बोतल (1 लीटर)', price: 30, qty: 2 }], extras_total: 60, note: 'कम चीनी', status: 'ordered', ordered_at: add(-1) + 'T21:10:00+05:30' },
          { order_id: 'BF-D2', booking_id: 'DEMO-2', date: add(1), members: 3, tea: 3, coffee: 0, items: ['poha', 'samosa'], extras: [], extras_total: 0, note: '', status: 'ordered', ordered_at: td + 'T07:40:00+05:30' }],
        notes: [{ text: 'मेहमान ने सुबह 8 बजे नाश्ता मांगा है', at: add(-1) + 'T19:30:00+05:30', by: 'रमेश (डेमो)' }] }),
      bk('DEMO-3', 'divinestay', 'Sample Guest Patel', add(-2), td, 7, 'Airbnb', { state: 'paid', amount: 0 }, '9000000003', { arrived: add(-2) + 'T12:05:00+05:30', paid_list: [{ id: 'COL-D1', method: 'UPI', amount: 3000, proof: true, at: td + 'T13:04:00+05:30', by: 'रमेश (डेमो)' }, { id: 'COL-D2', method: 'Cash', amount: 2000, proof: false, at: td + 'T13:05:00+05:30', by: 'रमेश (डेमो)', cash_status: 'with_staff' }] }),
      bk('DEMO-4', 'villa-aranya', 'Sample Guest Khan', add(1), add(3), 5, 'Direct · Phone', { state: 'due', amount: 3000 }, '9000000004', { children: 2, check: check('villa-aranya', 7, 0), ids: { eci: 0, staff: 0, bad: 0, check: null } }),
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
      drinks: [{ id: 'tea', en: 'Tea', hi: 'चाय' }, { id: 'coffee', en: 'Coffee', hi: 'कॉफ़ी' }], extras: [{ id: 'extra-poha', en: 'Extra poha (plate)', hi: 'अतिरिक्त पोहा (प्लेट)', price: 75 }, { id: 'extra-samosa', en: 'Extra samosa (2 pcs)', hi: 'अतिरिक्त समोसा (2)', price: 50 }, { id: 'extra-jalebi', en: 'Extra jalebi (plate)', hi: 'अतिरिक्त जलेबी (प्लेट)', price: 100 }, { id: 'extra-toast', en: 'Extra bread toast (2 slices)', hi: 'अतिरिक्त ब्रेड टोस्ट (2 स्लाइस)', price: 60 }, { id: 'extra-tea', en: 'Extra tea', hi: 'अतिरिक्त चाय', price: 40 }, { id: 'extra-coffee', en: 'Extra coffee', hi: 'अतिरिक्त कॉफ़ी', price: 40 }, { id: 'water-500', en: 'Water bottle (500 ml)', hi: 'पानी की बोतल (500 ml)', price: 20 }, { id: 'water-1l', en: 'Water bottle (1 litre)', hi: 'पानी की बोतल (1 लीटर)', price: 30 }] },
  };
  // Staff manager demo: /staff/?demo=1&as=manager (fictional; pictures are drawn, not real photos)
  var MGR = /[?&]as=manager\b/.test(location.search);
  if (MGR) { D.staff.name = 'सुरेश (डेमो मैनेजर)'; D.staff.role = 'manager'; D.staff.login_id = '9000000009'; }
  D.photos.push({ photo_id: 'P5', place: 'om-shanti-stay', area: 'room', clean: 'clean', score: 96, taken_at: td + 'T08:05:00+05:30', note_hi: '', note_en: '', review: 'ok', reviewed_by: 'सुरेश' },
    { photo_id: 'P6', place: 'villa-aranya', area: 'room', clean: 'clean', score: 90, taken_at: td + 'T10:02:00+05:30', note_hi: '', note_en: '' },
    { photo_id: 'P7', place: 'villa-aranya', area: 'bathroom', clean: 'unsure', score: 62, taken_at: td + 'T10:05:00+05:30', note_hi: 'फोटो धुंधली है', note_en: 'photo is blurred', flags: 'old' });
  var INSP = [
    { insp_id: 'INS-D1', date: td, place: 'villa-aranya', revision: 1, status: 'submitted', score: 84, photos: 5, checklist: '6/10', issues: 0, summary_hi: '84/100 · 5 फोटो · ठीक करें बाथरूम: फोटो धुंधली है', summary: '84/100 from 5 photos · fix bathroom: photo is blurred', arrival: add(1), submitted_at: td + 'T10:20:00+05:30', submitted_by: 'रमेश' },
    { insp_id: 'INS-D2', date: td, place: 'rudrangan-suites|classic', revision: 2, status: 'submitted', score: 91, photos: 5, checklist: '10/10', issues: 0, summary_hi: '91/100 · 5 फोटो', summary: '91/100 from 5 photos', arrival: td, submitted_at: td + 'T11:05:00+05:30', submitted_by: 'रमेश' },
    { insp_id: 'INS-D0', date: td, place: 'om-shanti-stay', revision: 1, status: 'approved', score: 96, photos: 5, checklist: '', issues: 0, summary_hi: '96/100', summary: '96/100', submitted_at: td + 'T08:30:00+05:30', submitted_by: 'रमेश', decided_by: 'सुरेश' },
  ];
  function mgrBoard() {
    var rv = places.map(function (p) {
      var mine = D.photos.filter(function (x) { return x.place === p.key; }), need = p.need.room + p.need.bathroom + p.need.kitchen, missing = [];
      ['room', 'bathroom', 'kitchen'].forEach(function (a) { var n = p.need[a] - mine.filter(function (x) { return x.area === a; }).length; if (n > 0) missing.push(n + ' ' + a + (n > 1 ? 's' : '')); });
      var got = mine.reduce(function (s2, x) { return s2 + (x.review === 'ok' ? 1 : x.review === 'redo' ? 0 : x.clean === 'clean' ? x.score / 100 : 0.4); }, 0);
      var bad = mine.filter(function (x) { return x.review === 'redo' || (!x.review && x.clean !== 'clean'); }).map(function (x) { return { area: x.area, photo_id: x.photo_id, note_en: x.note_en, note_hi: x.note_hi }; });
      var arr = D.bookings.filter(function (b) { return b.place === p.key && (b.checkin === td || b.checkin === add(1)); }).map(function (b) { return (b.checkin === td ? 'today' : 'tomorrow') + ': ' + b.guest; });
      return { key: p.key, name: p.name, score: Math.round(100 * Math.min(got, need) / need), status: bad.length ? 'issues' : missing.length ? 'missing' : 'ready', need: need, have: Math.min(mine.length, need), missing: missing, arrival: arr, unchecked: 0, flagged: 0, week: 80 + (p.need.room * 3), items_missing: p.key === 'rudrangan-suites|classic' ? ['fresh towels'] : [], issues: bad };
    });
    var need = rv.reduce(function (s2, p) { return s2 + p.need; }, 0);
    return { ok: true, today: td, staff: D.staff, places: places, ai: true, review: { score: Math.round(rv.reduce(function (s2, p) { return s2 + p.score * p.need; }, 0) / need), places: rv,
      prep: [{ guest: 'Sample Guest Sharma', place: 'Rudrangan Suites · Classic', checkin: td, done: 6, total: 10, left_hi: ['साबुन × 2', 'टॉयलेटरी किट (टूथपेस्ट, कंघी) × 6', 'वाई-फ़ाई और नियम वाला कार्ड कमरे में'], left: ['Soap × 2', 'Toiletries kit (toothpaste, comb) × 6', 'Wi-Fi and house rules card in the room'] }] },
      readiness: D.readiness.map(function (r) { var i = INSP.filter(function (x) { return x.place === r.key && x.status === 'submitted'; })[0]; return i ? Object.assign({}, r, { status: 'awaiting', cleaning: 'awaiting' }) : r; }),
      inspections: INSP, photos: D.photos, history: [], issues: D.issues.map(function (x) { return Object.assign({ by: 'रमेश' }, x); }), cameras: true };
  }
  var DEMO_CAMS = [['c1', 'मुख्य गेट', ''], ['c2', 'पार्किंग', ''], ['c3', 'Rudrangan लॉबी', 'Rudrangan Suites'], ['c4', 'Villa Aranya लॉन', 'Villa Aranya'], ['c5', 'Divinestay गेट', 'Divinestay']]
    .map(function (c, i) { return { id: c[0], name: c[1], villa_name: c[2], online: i !== 4, encrypted: false, stills: i === 2 }; });
  function demoPic(label, hue) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(' + hue + ',35%,82%)"/><stop offset="1" stop-color="hsl(' + hue + ',30%,64%)"/></linearGradient></defs><rect width="640" height="400" fill="url(#g)"/>' +
      '<rect x="70" y="190" width="500" height="130" rx="14" fill="#fff" opacity=".75"/><rect x="90" y="150" width="200" height="60" rx="10" fill="#fff" opacity=".9"/><text x="320" y="370" font-family="sans-serif" font-size="26" text-anchor="middle" fill="#12301F">DEMO · ' + label + '</text></svg>';
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
  }
  /** A made-up sample ID card for the demo (no real person, no real number). */
  function demoIdPic(name, side) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><rect width="640" height="400" rx="24" fill="#F4F1E8"/><rect x="0" y="0" width="640" height="70" rx="24" fill="#1F4D3A"/><text x="320" y="46" font-family="sans-serif" font-size="28" font-weight="700" text-anchor="middle" fill="#fff">SAMPLE ID · NOT REAL</text>' +
      (side === 'back' ? '<text x="40" y="160" font-family="sans-serif" font-size="24" fill="#333">Address: Sample Street, Demo City</text><text x="40" y="210" font-family="sans-serif" font-size="24" fill="#333">Back side (demo)</text>'
        : '<rect x="40" y="100" width="150" height="190" rx="12" fill="#C9D6CF"/><circle cx="115" cy="170" r="38" fill="#8FA89A"/><rect x="70" y="220" width="90" height="50" rx="25" fill="#8FA89A"/><text x="220" y="150" font-family="sans-serif" font-size="30" font-weight="700" fill="#12301F">' + name + '</text><text x="220" y="200" font-family="sans-serif" font-size="24" fill="#333">XXXX XXXX 0000</text><text x="220" y="245" font-family="sans-serif" font-size="22" fill="#555">Demo card for the staff app</text>') +
      '<text x="320" y="370" font-family="sans-serif" font-size="22" text-anchor="middle" fill="#B88A2C">DEMO · ' + side.toUpperCase() + '</text></svg>';
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
  }
  var IDS = {
    'DEMO-1': { checkins: [{ ref: 'ECI-DEMO1', guest: 'Sample Guest Sharma', adults: '6', children: '0', members: 'Sample Member A (34, Female, wife); Sample Member B (60, Male, father); Sample Member C (58, Female, mother)', id_type: 'Aadhaar (masked)', id_last4: '0000' }],
      files: [{ key: 'G1-d1', source: 'echeckin', who: 'Sample Guest Sharma', side: 'front', id_type: 'Aadhaar (masked)', added_at: td + 'T09:10:00+05:30', added_by: 'guest (e-check-in)', check: '', pic: 'front' },
        { key: 'G2-d1', source: 'echeckin', who: 'other adult', side: 'front', id_type: 'Aadhaar (masked)', added_at: td + 'T09:10:00+05:30', added_by: 'guest (e-check-in)', check: '', pic: 'front' }], checks: [] },
    'DEMO-4': { checkins: [], files: [], checks: [] },
  };
  function idsOf(id) { return IDS[id] || (IDS[id] = { checkins: [], files: [], checks: [] }); }
  var seq = 1, areaTurn = 0;
  var CAMLOG = [
    { log_id: 'L-1', ts: td + 'T01:42:00+05:30', cam_id: 'c1', cam_name: 'मुख्य गेट', kind: 'motion', severity: 'medium', text_en: 'Person detected at 1:42 AM (night)', text_hi: 'व्यक्ति दिखा · 1:42 AM (रात)' },
    { log_id: 'L-2', ts: td + 'T07:00:00+05:30', cam_id: 'c2', cam_name: 'पार्किंग', kind: 'ai', severity: 'low', text_en: 'Parking · 2 vehicles, gate closed', text_hi: 'पार्किंग · 2 गाड़ियाँ, गेट बंद', people: '0' },
    { log_id: 'L-3', ts: td + 'T09:15:00+05:30', cam_id: 'c5', cam_name: 'Divinestay गेट', kind: 'offline', severity: 'medium', text_en: 'Camera went offline (no power or Wi-Fi).', text_hi: 'कैमरा बंद हो गया (बिजली या वाई-फ़ाई नहीं)।', ack_by: 'सुरेश (डेमो)', ack_at: td + 'T09:40:00+05:30', ack_note: 'राउटर फिर चालू किया' },
    { log_id: 'L-4', ts: td + 'T13:00:00+05:30', cam_id: 'c4', cam_name: 'Villa Aranya लॉन', kind: 'ai', severity: 'high', text_en: 'Lawn · ⚠ Garden tap left running, water on the path', text_hi: 'लॉन · ⚠ बगीचे का नल खुला है, रास्ते पर पानी', people: '0' }];
  var INCS = [
    { incident_id: 'INC-1', opened_at: td + 'T01:42:00+05:30', last_at: td + 'T02:10:00+05:30', cam_id: 'c1', cam_name: 'मुख्य गेट', category: 'night_movement', priority: 'high', status: 'new', title_en: 'Movement at night', title_hi: 'रात में हलचल', detail_en: 'Person detected at 1:42 AM (night)', detail_hi: 'व्यक्ति दिखा · 1:42 AM (रात)', count: 2, evidence: true, evidence_at: td + 'T02:10:00+05:30', assigned_to: '', history: [] },
    { incident_id: 'INC-2', opened_at: td + 'T13:00:00+05:30', last_at: td + 'T13:00:00+05:30', cam_id: 'c4', cam_name: 'Villa Aranya लॉन', category: 'gate', priority: 'medium', status: 'acknowledged', title_en: 'Gate or door left open', title_hi: 'गेट या दरवाज़ा खुला', detail_en: 'AI look: side gate left open', detail_hi: 'एआई: साइड गेट खुला', count: 1, evidence: true, evidence_at: td + 'T13:00:00+05:30', assigned_to: '', history: [] },
    { incident_id: 'INC-3', opened_at: td + 'T09:15:00+05:30', last_at: td + 'T09:15:00+05:30', cam_id: 'c5', cam_name: 'Divinestay गेट', category: 'camera_health', priority: 'medium', status: 'resolved', title_en: 'Camera went offline', title_hi: 'कैमरा बंद हो गया', detail_en: 'Camera went offline (no power or Wi-Fi).', detail_hi: 'कैमरा बंद हो गया', count: 1, evidence: false, assigned_to: '', resolved_by: 'system', history: [] },
  ];
  function incCounts() { var o = INCS.filter(function (x) { return ['new', 'acknowledged', 'investigating'].indexOf(x.status) >= 0; }); return { open: o.length, critical: o.filter(function (x) { return x.priority === 'critical'; }).length, high: o.filter(function (x) { return x.priority === 'high'; }).length, today: INCS.length, resolved: 1, false_positive: 0 }; }
  function S_DEMO_CAM() { return /[?&]lang=en\b/.test(location.search) ? 'Demo: live video plays here once the EZVIZ cameras are connected.' : 'डेमो: EZVIZ कैमरे जुड़ने के बाद यहाँ लाइव वीडियो चलेगा।'; }
  // supplies and bill claims (staff/supplies.js): sample rows, kept on the phone only
  var SUPV = [{ id: 'ap-suite', name: 'AP Suite' }, { id: 'divinestay', name: 'Divinestay' }, { id: 'villa-aranya', name: 'Villa Aranya' }, { id: 'om-shanti-stay', name: 'Om Shanti Stay' }, { id: 'rudrangan-suites', name: 'Rudrangan Suites' }];
  function supPlace(id) { var v = SUPV.filter(function (x) { return x.id === id; })[0]; return v ? v.name : 'सभी विला'; }
  function supRow(o) { return Object.assign({ req_id: 'S' + Math.random().toString(36).slice(2, 8), kind: 'request', status: 'requested', created_at: now(), staff_name: 'महेश', property_id: 'ap-suite', item: '', qty: '', unit: 'pcs', urgency: 'normal', note: '', amount: '', paid_on: '', shop: '', has_bill: false, link_req: '', who_buys: '', order_ref: '', expected: '', approved_amount: '', founder_note: '', status_at: '' }, o, { place: supPlace(o.property_id || 'ap-suite') }); }
  D.supplies = { villas: SUPV, units: ['pcs', 'bottle', 'litre', 'kg', 'packet', 'box', 'roll', 'set'], owed: 340, pending: 180, paid: 950,
    requests: [
      supRow({ item: 'फिनाइल / Phenyl', qty: 2, unit: 'bottle', urgency: 'today', status: 'ordered', order_ref: 'Blinkit', expected: add(1) }),
      supRow({ item: 'झाड़ू / Broom', qty: 1, status: 'requested', property_id: 'divinestay' }),
      supRow({ item: 'कोलिन / Colin', qty: 1, unit: 'bottle', status: 'approved_buy' }),
      supRow({ item: 'बल्ब / Bulb', qty: 3, status: 'delivered', property_id: 'villa-aranya' }),
      supRow({ item: 'रूम फ्रेशनर / Room freshener', qty: 4, unit: 'bottle', status: 'rejected', founder_note: 'पिछले हफ्ते 6 आए थे, पहले वो इस्तेमाल करें।' }),
    ],
    claims: [
      supRow({ kind: 'claim', status: 'submitted', item: 'पोछा / Mop', amount: 180, paid_on: add(-1), shop: 'गुप्ता किराना', has_bill: true }),
      supRow({ kind: 'claim', status: 'approved', item: 'डिटर्जेंट / Detergent', amount: 340, approved_amount: 340, paid_on: add(-4), shop: 'महाकाल जनरल स्टोर', has_bill: true }),
      supRow({ kind: 'claim', status: 'reimbursed', item: 'बिजली मिस्त्री / Electrician', amount: 950, approved_amount: 950, paid_on: add(-12), has_bill: true }),
    ] };
  function supBack() { var s = D.supplies; s.owed = 0; s.pending = 0; s.paid = 0; s.claims.forEach(function (c) { if (c.status === 'approved') s.owed += c.approved_amount; if (c.status === 'submitted') s.pending += c.amount; if (c.status === 'reimbursed') s.paid += c.approved_amount; }); return delay({ ok: true, supplies: s }); }
  function supBill(amount) {
    var c = document.createElement('canvas'); c.width = 360; c.height = 480; var g = c.getContext('2d');
    g.fillStyle = '#fffdf6'; g.fillRect(0, 0, 360, 480); g.fillStyle = '#333'; g.font = 'bold 22px sans-serif'; g.fillText('SAMPLE BILL', 100, 50); g.font = '16px sans-serif';
    g.fillText('डेमो · NOT REAL', 115, 80); g.fillText('Item ........ 1', 40, 160); g.font = 'bold 26px sans-serif'; g.fillText('Total ₹' + amount, 90, 260); return c.toDataURL('image/jpeg', 0.8);
  }
  // profile: KYC and monthly pay (staff/profile.js): sample payouts, nothing is sent
  var prevMonth = function (n) { var d = new Date(Date.parse(td + 'T00:00:00Z')); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 7); };
  D.kyc = { status: '', has_front: false, front_type: '', has_back: false, back_type: '', family: null, agree_version: '', agreed_at: '', sign_name: '', signed_at: '', has_sign: false, has_pdf: false, submitted_at: '', review_note: '', current_version: 'v1-2026-12',
    payouts: [
      { payout_id: 'SPO-1', period: prevMonth(1), amount: 12000, paid_on: add(-3), mode: 'UPI', ref: 'UTR 4XXXXXXXX812', note: '', has_proof: true, status: 'active' },
      { payout_id: 'SPO-2', period: prevMonth(2), amount: 12000, paid_on: add(-33), mode: 'UPI', ref: 'UTR 4XXXXXXXX377', note: '', has_proof: true, status: 'active' },
      { payout_id: 'SPO-3', period: prevMonth(2), amount: 1500, paid_on: add(-40), mode: 'Cash', ref: '', note: 'दिवाली बोनस', has_proof: false, status: 'active' },
    ] };
  function kycBack() { return delay({ ok: true, kyc: D.kyc }); }
  function proofPic(amount) {
    var c = document.createElement('canvas'); c.width = 360; c.height = 560; var g = c.getContext('2d');
    g.fillStyle = '#f4f7fb'; g.fillRect(0, 0, 360, 560); g.fillStyle = '#1E7A4B'; g.beginPath(); g.arc(180, 130, 44, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 44px sans-serif'; g.fillText('✓', 162, 146);
    g.fillStyle = '#222'; g.font = 'bold 30px sans-serif'; g.fillText('₹' + amount, 120, 240); g.font = '16px sans-serif'; g.fillText('SAMPLE PAYMENT · डेमो', 88, 280); g.fillText('NOT A REAL SCREENSHOT', 80, 310); return c.toDataURL('image/jpeg', 0.8);
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function delay(v) { return new Promise(function (res) { setTimeout(function () { res(clone(v)); }, 350); }); }
  window.StaffDemo = {
    api: function (action, b) {
      if (action === 'f.st.home') return delay(D);
      if (action === 'f.st.mgr.board') return delay(mgrBoard());
      if (action === 'f.st.mgr.img') { var px = D.photos.filter(function (x) { return x.photo_id === b.photo_id; })[0] || {}; return delay({ ok: true, image: demoPic((px.area || 'room').toUpperCase(), { room: 40, bathroom: 190, kitchen: 100 }[px.area] || 40) }); }
      if (action === 'f.st.mgr.photo') { var pr2 = D.photos.filter(function (x) { return x.photo_id === b.photo_id; })[0]; if (b.review === 'redo' && !b.note) return delay({ ok: false, code: 'note' }); pr2.review = b.review; pr2.review_note = b.note || ''; return delay({ ok: true, photo: pr2 }); }
      if (action === 'f.st.mgr.inspect') { var ix = INSP.filter(function (x) { return x.insp_id === b.insp_id; })[0]; ix.status = b.decision === 'approve' ? 'approved' : 'correction'; ix.decision_note = b.note || ''; D.readiness.forEach(function (r) { if (r.key === ix.place) { r.status = ix.status === 'approved' ? 'guest_ready' : 'correction'; r.cleaning = ix.status; } }); return delay({ ok: true, inspection: ix }); }
      if (action === 'f.st.mgr.issue') { D.issues = D.issues.filter(function (x) { return x.issue_id !== b.issue_id; }); return delay({ ok: true }); }
      if (action === 'f.st.mgr.recheck') return delay({ ok: true, rechecked: 1, board: mgrBoard() });
      if (action === 'f.st.ci.list') return delay({ ok: true, incidents: INCS, counts: incCounts() });
      if (action === 'f.st.ci.update') { var ic = INCS.filter(function (x) { return x.incident_id === b.incident_id; })[0]; if (!ic) return delay({ ok: false, code: 'not_found' }); if ((b.status === 'resolved' || b.status === 'false_positive') && ic.priority === 'critical' && !b.note) return delay({ ok: false, code: 'note', error: 'Write what you found.' }); ic.status = b.status || ic.status; if (b.status === 'investigating') ic.assigned_to = 'सुरेश (डेमो)'; return delay({ ok: true, incident: ic }); }
      if (action === 'f.st.ci.evidence') return delay({ ok: true, image: demoPic('EVIDENCE', 20), taken_at: now() });
      if (action === 'f.st.ci.rec') return delay({ ok: false, code: 'no_recording' });
      if (action === 'f.st.ci.health') return delay({ ok: true, cameras: DEMO_CAMS.map(function (c, i) { return { id: c.id, name: c.name, villa_name: c.villa_name, online: c.online, uptime: c.online ? 100 - i : 62, checks: 24, last: { ts: now(), status: !c.online ? 'offline' : i === 3 ? 'dark' : 'ok', note: i === 3 ? 'The picture is much smaller than usual for this hour: it may be dark, covered or blocked.' : '' } }; }) });
      if (action === 'f.st.ci.search') return delay({ ok: true, explain: 'last 7 days · all your cameras · kinds: motion', how: 'rules', incidents: [], results: CAMLOG.filter(function (x) { return x.kind === 'motion'; }), note: '' });
      if (action === 'f.st.cam.list') return delay({ ok: true, ready: true, cameras: DEMO_CAMS });
      if (action === 'f.st.cam.log') {
        var on = DEMO_CAMS.filter(function (c) { return c.online; }).length, open = CAMLOG.filter(function (x) { return x.severity !== 'low' && x.kind !== 'online' && !x.ack_at; }).length;
        return delay({ ok: true, log: CAMLOG.slice().sort(function (x, y) { return x.ts < y.ts ? 1 : -1; }), summary: { movement: CAMLOG.filter(function (x) { return x.kind === 'motion'; }).length, night: 1, concerns: CAMLOG.filter(function (x) { return (x.kind === 'ai' || x.kind === 'report') && x.severity !== 'low'; }).length, ai_looks: CAMLOG.filter(function (x) { return x.kind === 'ai'; }).length, unchecked: open, online: on, cameras: DEMO_CAMS.length } });
      }
      if (action === 'f.st.cam.ack') { var ax = CAMLOG.filter(function (x) { return x.log_id === b.log_id; })[0]; if (!ax) return delay({ ok: false, code: 'not_found' }); ax.ack_by = 'सुरेश (डेमो)'; ax.ack_at = now(); ax.ack_note = b.note || ''; return delay({ ok: true, log_id: ax.log_id, ack_by: ax.ack_by, ack_at: ax.ack_at, ack_note: ax.ack_note }); }
      if (action === 'f.st.cam.ai.now') {
        var cm = DEMO_CAMS.filter(function (c) { return c.id === b.id; })[0] || { name: '' };
        var note = { scene_en: 'Entrance and parking, quiet', scene_hi: 'प्रवेश और पार्किंग, शांत', people: 1, vehicles: 2, gate: 'closed', concerns: [{ en: 'A bag is left alone near the entrance', hi: 'प्रवेश के पास एक बैग अकेला रखा है', severity: 'medium' }], severity: 'medium' };
        CAMLOG.push({ log_id: 'L' + (seq++), ts: now(), cam_id: b.id, cam_name: cm.name, kind: 'ai', severity: 'medium', text_en: note.scene_en + ' · 1 people, 2 vehicles, gate closed · ⚠ ' + note.concerns[0].en, text_hi: note.scene_hi + ' · 1 लोग, 2 गाड़ियाँ, गेट बंद · ⚠ ' + note.concerns[0].hi, people: '1' });
        return delay({ ok: true, note: note });
      }
      if (action === 'f.st.cam.report') {
        if (!b.text) return delay({ ok: false, code: 'note' });
        var cr = DEMO_CAMS.filter(function (c) { return c.id === b.id; })[0] || { name: '' };
        CAMLOG.push({ log_id: 'L' + (seq++), ts: now(), cam_id: b.id, cam_name: cr.name, kind: 'report', severity: b.severity || 'medium', text_en: 'Suresh (demo): ' + b.text, text_hi: 'सुरेश (डेमो): ' + b.text });
        return delay({ ok: true, reported: true });
      }
      if (action === 'f.st.cam.live') return delay({ ok: false, code: 'demo', error: S_DEMO_CAM() });
      if (action === 'f.st.cam.snap') return delay({ ok: true, image: demoPic('CAMERA', 150) });
      if (action === 'f.st.mark' || action === 'f.st.checkout') {
        var bb = D.bookings.filter(function (y) { return y.id === b.booking_id; })[0], at = b.time ? td + 'T' + b.time + ':00+05:30' : now();
        if (b.time && Date.parse(at) > Date.now() + 300000) return delay({ ok: false, code: 'future' });
        if (action === 'f.st.checkout' && !(b.review && b.review.rating)) return delay({ ok: false, code: 'rating' });
        var late = (b.what === 'left' || action === 'f.st.checkout') && bb && (td > bb.checkout || (td === bb.checkout && b.time > '10:00'));
        if (action === 'f.st.checkout' && bb) bb.reviewed = true;
        return delay({ ok: true, at: at, late: !!late });
      }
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
      if (action === 'f.st.ids.list') { var gb = D.bookings.filter(function (y) { return y.id === b.booking_id; })[0], gi = idsOf(b.booking_id); return delay({ ok: true, booking_id: b.booking_id, adults: gb ? gb.adults : 0, children: gb ? gb.children : 0, guest: gb ? gb.guest : '', checkins: gi.checkins, files: gi.files.map(function (f) { var o = Object.assign({}, f); delete o.pic; return o; }), checks: gi.checks, types: ['Aadhaar (masked)', 'Aadhaar', 'Passport', 'Driving licence', 'Voter ID', 'Other'] }); }
      if (action === 'f.st.ids.img') { var gf = idsOf(b.booking_id).files.filter(function (f) { return f.key === b.key; })[0]; if (!gf) return delay({ ok: false, code: 'not_found' }); return delay({ ok: true, image: gf.pic === 'photo' ? gf.img : demoIdPic(gf.who === 'other adult' ? 'Sample Member A' : gf.who, gf.side) }); }
      if (action === 'f.st.ids.upload') { var gu = idsOf(b.booking_id), nf = { key: 'G' + (gu.files.length + 1) + '-up', source: 'staff', who: b.who, side: b.side, id_type: b.id_type, added_at: now(), added_by: D.staff.name, check: 'ok', pic: 'photo', img: b.image }; gu.files.push(nf); return delay({ ok: true, file: { who: b.who, side: b.side, id_type: b.id_type, added_at: nf.added_at } }); }
      if (action === 'f.st.ids.mark') { var gm = idsOf(b.booking_id).files.filter(function (f) { return f.key === b.key; })[0]; if (!gm) return delay({ ok: false, code: 'not_found' }); if (b.check === 'bad' && !b.note) return delay({ ok: false, code: 'note' }); gm.check = b.check; gm.note = b.note || ''; gm.check_by = D.staff.name; gm.check_at = now(); return delay({ ok: true, key: gm.key, check: gm.check }); }
      if (action === 'f.st.ids.verify') { if (b.result === 'missing' && !b.note) return delay({ ok: false, code: 'note' }); var gc = { result: b.result, adults: '', files: idsOf(b.booking_id).files.length, note: b.note || '', at: now(), by: D.staff.name }; idsOf(b.booking_id).checks.push(gc); return delay({ ok: true, check: gc }); }
      if (action === 'f.st.lang' || action === 'f.st.logout') return delay({ ok: true });
      if (action === 'f.st.bf.link') return delay({ ok: true, url: 'https://www.apvillasandresorts.in/breakfast/?demo=1' });
      if (action === 'f.st.bf.status') { var fo = null; D.bookings.forEach(function (y) { (y.bf || []).forEach(function (o) { if (o.order_id === b.order_id) { o.status = b.status; fo = o; } }); }); return delay(fo ? { ok: true, order: fo } : { ok: false, error: 'Order not found.' }); }
      if (action === 'f.st.note') { var nb = D.bookings.filter(function (y) { return y.id === b.booking_id; })[0], nn = { text: b.text, at: now(), by: D.staff.name }; (nb.notes = nb.notes || []).push(nn); return delay({ ok: true, note: nn }); }
      if (action === 'f.st.pay') {
        var parts = b.parts || [{ method: b.method, amount: b.amount, ref: b.ref }], tot = parts.reduce(function (s2, x) { return s2 + Number(x.amount); }, 0);
        var cols = parts.map(function (x, n) { return { id: 'COL-' + Date.now() + n, kind: b.kind === 'bill' ? 'bill' : 'stay', booking_id: b.booking_id || '', method: x.method === 'upi' ? 'UPI' : 'Cash', amount: Number(x.amount), ref: x.ref || '', proof: !!x.image, source: x.source || '', at: now(), by: D.staff.name, cash_status: x.method === 'cash' ? 'with_staff' : '' }; });
        cols.forEach(function (c) { if (c.method === 'Cash') { D.money.today_cash += c.amount; D.money.with_me += c.amount; D.money.with_me_count++; } else D.money.today_upi += c.amount; });
        if (b.kind === 'bill') { var x = D.bills.filter(function (y) { return y.bill_id === b.bill_id; })[0]; cols.forEach(function (c) { c.bill_no = x.bill_no; c.guest = x.guest_name; }); D.money.recent = cols.concat(D.money.recent); x.status = 'paid'; x.paid_method = cols.map(function (c) { return c.method; }).join(' + '); D.bookings.forEach(function (y) { if (y.id === x.booking_id) y.bills_due = Math.max(0, y.bills_due - x.total); }); return delay({ ok: true, bill: x, collections: cols, money: D.money }); }
        var k = D.bookings.filter(function (y) { return y.id === b.booking_id; })[0]; cols.forEach(function (c) { c.guest = k.guest; }); D.money.recent = cols.concat(D.money.recent);
        if (k.collect.state === 'due') { var left = k.collect.amount - tot; k.collect = left > 0.5 ? { state: 'due', amount: left } : { state: parts.every(function (x) { return x.method === 'upi'; }) ? 'online' : 'paid', amount: 0 }; }
        k.paid_list = (k.paid_list || []).concat(cols);
        return delay({ ok: true, collect: k.collect, collections: cols, money: D.money });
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
      if (action === 'f.st.kyc.doc') { if (!b.file) return delay({ ok: false, code: 'file' }); var pdf = /^data:application\/pdf/.test(b.file); if (b.side === 'front') { D.kyc.has_front = true; D.kyc.front_type = pdf ? 'application/pdf' : 'image/jpeg'; if (pdf) D.kyc.has_back = false; } else { D.kyc.has_back = true; D.kyc.back_type = 'image/jpeg'; } if (!D.kyc.status) D.kyc.status = 'in_progress'; return kycBack(); }
      if (action === 'f.st.kyc.family') { D.kyc.family = { name: b.name, relation: b.relation, phone: b.phone }; if (!D.kyc.status) D.kyc.status = 'in_progress'; return kycBack(); }
      if (action === 'f.st.kyc.submit') { if (!b.agree) return delay({ ok: false, code: 'agree' }); Object.assign(D.kyc, { status: 'submitted', agree_version: b.agreement_version, agreed_at: now(), signed_at: now(), sign_name: b.sign_name, has_sign: true, has_pdf: false, submitted_at: now() }); return kycBack(); }
      if (action === 'f.st.kyc.file') { var po = D.kyc.payouts.filter(function (y) { return y.payout_id === b.payout_id; })[0]; return delay(po ? { ok: true, data: proofPic(po.amount), type: 'image/jpeg' } : { ok: false, code: 'not_found' }); }
      if (action === 'f.st.kyc.get') return kycBack();
      if (action === 'f.st.sup.request') { if (!b.item) return delay({ ok: false, code: 'item' }); var nr = supRow({ item: b.item, qty: b.qty, unit: b.unit, urgency: b.urgency, note: b.note || '', property_id: b.property_id || 'all' }); D.supplies.requests.unshift(nr); return supBack(); }
      if (action === 'f.st.sup.cancel' || action === 'f.st.sup.received') { var sr = D.supplies.requests.filter(function (y) { return y.req_id === b.req_id; })[0]; if (!sr) return delay({ ok: false, code: 'not_found' }); sr.status = action === 'f.st.sup.cancel' ? 'cancelled' : 'delivered'; sr.status_at = now(); return supBack(); }
      if (action === 'f.st.sup.claim') { if (!b.image) return delay({ ok: false, code: 'image' }); D.supplies.claims.unshift(supRow({ kind: 'claim', status: 'submitted', item: b.item, amount: Number(b.amount), paid_on: b.paid_on, shop: b.shop || '', has_bill: true, img: b.image, property_id: b.property_id || 'all' }));
        if (b.link_req) D.supplies.requests.forEach(function (y) { if (y.req_id === b.link_req) y.status = 'delivered'; }); return supBack(); }
      if (action === 'f.st.sup.img') { var sc = D.supplies.claims.filter(function (y) { return y.req_id === b.req_id; })[0]; if (!sc) return delay({ ok: false, code: 'not_found' }); return delay({ ok: true, image: sc.img || supBill(sc.amount) }); }
      return delay({ ok: false, error: 'Unknown action.' });
    },
  };
})();
