/**
 * AP Villas · e-bill maker. Draws a bill on the printed bill book template (A5 "Bill / Cash Memo", guest copy; image
 * /staff/bill-template.jpg made from ap-villas-print/10-Bill-Book-A5-blank-template) and turns it into a PDF on the phone,
 * so it works without any outside service. Used by the staff app (/staff/) and by Founder OS (Staff & housekeeping → Bills).
 * 12 lines fit on a page; longer bills continue on more pages, totals on the last page.
 */
(function () {
  'use strict';
  var TEMPLATE = '/staff/bill-template.jpg';
  // Positions in pixels on the 1166 × 1654 template image
  var L = {
    no: [1031, 300, 71], date: [935, 340, 165], guest: [180, 409, 335], phone: [748, 409, 195], villa: [172, 454, 322], ref: [796, 454, 165],
    cats: { dining: [72, 536], aarti: [225, 536], travel: [368, 536], extra_stay: [513, 536], laundry: [770, 536], other: [884, 536] },
    row0: 647, rowH: 48.85, rows: 12, desc: [150, 572], qty: 771, rate: 930, amt: 1088,
    words: [63, 1292, 1350, 548], sub: [1088, 1264], disc: [1088, 1318], gst: [1088, 1372], total: [1088, 1430],
    pay: { cash: [72, 1430], upi: [162, 1430], card: [239, 1430], villa: [328, 1430] }, upiRef: [236, 1478, 230],
    signL: [228, 1527], signR: [936, 1527],
  };
  var INK = '#1C2421', GREEN = '#1F4D3A', FONT = '"Hanken Grotesk", "Noto Sans Devanagari", "Nirmala UI", Arial, sans-serif';

  // ---------------------------------------------------------------- numbers ----------------
  function inr(n) { var v = Math.round(Number(n) * 100) / 100; return v.toLocaleString('en-IN', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  var ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  var TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  function two(n) { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''); }
  function three(n) { var h = Math.floor(n / 100), r = n % 100; return (h ? ONES[h] + ' Hundred' + (r ? ' ' : '') : '') + (r ? two(r) : ''); }
  /** Indian numbering: 1,23,45,678 → "One Crore Twenty-Three Lakh Forty-Five Thousand Six Hundred Seventy-Eight". */
  function words(amount) {
    var rupees = Math.floor(Math.abs(amount)), paise = Math.round((Math.abs(amount) - rupees) * 100), out = [];
    var crore = Math.floor(rupees / 10000000), lakh = Math.floor(rupees / 100000) % 100, thousand = Math.floor(rupees / 1000) % 100, rest = rupees % 1000;
    if (crore) out.push((crore > 99 ? three(crore % 1000) : two(crore)) + ' Crore');
    if (lakh) out.push(two(lakh) + ' Lakh'); if (thousand) out.push(two(thousand) + ' Thousand'); if (rest) out.push(three(rest));
    return 'Rupees ' + (out.length ? out.join(' ') : 'Zero') + (paise ? ' and ' + two(paise) + ' Paise' : '') + ' Only';
  }
  function dateText(d) { var t = new Date(String(d || '').slice(0, 10) + 'T00:00:00Z'); return isNaN(t) ? String(d || '') : t.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }); }

  // ---------------------------------------------------------------- drawing ----------------
  var tplPromise = null;
  function template() {
    if (!tplPromise) tplPromise = new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { tplPromise = null; rej(new Error('template')); }; im.src = TEMPLATE; });
    return tplPromise;
  }
  function fit(ctx, text, max, size, weight) {
    var s = size; text = String(text == null ? '' : text);
    do { ctx.font = (weight || 500) + ' ' + s + 'px ' + FONT; if (ctx.measureText(text).width <= max || s <= 14) break; s -= 1; } while (true);
    if (ctx.measureText(text).width > max) { while (text.length > 1 && ctx.measureText(text + '…').width > max) text = text.slice(0, -1); text += '…'; }
    return text;
  }
  function put(ctx, text, x, y, max, size, opts) {
    opts = opts || {}; if (text == null || text === '') return;
    ctx.fillStyle = opts.color || INK; ctx.textAlign = opts.align || 'left'; ctx.textBaseline = 'alphabetic';
    var t = max ? fit(ctx, text, max, size, opts.weight) : (ctx.font = (opts.weight || 500) + ' ' + size + 'px ' + FONT, String(text));
    ctx.fillText(t, x, y);
  }
  function tick(ctx, x, y) {
    ctx.save(); ctx.strokeStyle = GREEN; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x - 7, y - 1); ctx.lineTo(x - 2, y + 6); ctx.lineTo(x + 9, y - 9); ctx.stroke(); ctx.restore();
  }
  function wrap(ctx, text, max) {
    var parts = String(text).split(' '), lines = [''];
    parts.forEach(function (w) { var t = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w; if (ctx.measureText(t).width > max && lines[lines.length - 1]) lines.push(w); else lines[lines.length - 1] = t; });
    return lines;
  }
  function drawPage(im, b, items, page, pages, offset) {
    var c = document.createElement('canvas'); c.width = im.naturalWidth || 1166; c.height = im.naturalHeight || 1654;
    var ctx = c.getContext('2d'); ctx.drawImage(im, 0, 0, c.width, c.height);
    var sx = c.width / 1166, sy = c.height / 1654; ctx.scale(sx, sy);
    put(ctx, b.bill_no, L.no[0], L.no[1], L.no[2], 22, { weight: 700, color: GREEN });
    if (pages > 1) put(ctx, 'Page ' + page + ' of ' + pages, L.date[0] + L.date[2], 370, 0, 16, { align: 'right', color: '#55605B' });
    put(ctx, dateText(b.date), L.date[0], L.date[1], L.date[2], 22);
    put(ctx, b.guest_name, L.guest[0], L.guest[1], L.guest[2], 23);
    put(ctx, b.phone, L.phone[0], L.phone[1], L.phone[2], 22);
    put(ctx, b.place_name, L.villa[0], L.villa[1], L.villa[2], 22);
    put(ctx, b.ref, L.ref[0], L.ref[1], L.ref[2], 20);
    (b.categories || []).forEach(function (k) { var p = L.cats[k]; if (p) tick(ctx, p[0], p[1]); });
    items.forEach(function (it, i) {
      var y = L.row0 + i * L.rowH + 8, amt = Number(it.qty) * Number(it.rate);
      put(ctx, it.name, L.desc[0], y, L.desc[1], 22);
      put(ctx, String(it.qty), L.qty, y, 0, 22, { align: 'center' });
      put(ctx, inr(it.rate), L.rate, y, 0, 22, { align: 'right' });
      put(ctx, inr(amt), L.amt, y, 0, 22, { align: 'right', weight: 600 });
    });
    if (page < pages) { put(ctx, 'Continued on the next page', L.words[0], L.words[1], L.words[3], 20, { color: GREEN }); return c; }
    ctx.font = '500 20px ' + FONT; var w = wrap(ctx, words(b.total), L.words[3]);
    put(ctx, w[0], L.words[0], L.words[1], L.words[3], 20); if (w[1]) put(ctx, w.slice(1).join(' '), L.words[0], L.words[2], L.words[3], 20);
    put(ctx, '₹' + inr(b.subtotal), L.sub[0], L.sub[1], 0, 24, { align: 'right' });
    put(ctx, b.discount ? '− ₹' + inr(b.discount) : '—', L.disc[0], L.disc[1], 0, 24, { align: 'right' });
    put(ctx, '—', L.gst[0], L.gst[1], 0, 24, { align: 'right' });
    put(ctx, '₹' + inr(b.total), L.total[0], L.total[1], 0, 32, { align: 'right', weight: 700, color: '#FFFFFF' });
    var how = b.payment === 'cash' ? 'cash' : b.payment === 'upi' ? 'upi' : b.payment === 'villa' ? 'villa' : '';
    if (b.status === 'paid' && b.paid_method) how = /upi/i.test(b.paid_method) ? 'upi' : 'cash';
    if (how) tick(ctx, L.pay[how][0], L.pay[how][1]);
    var refTxt = b.method_ref || b.paid_ref || '';
    if (!refTxt && b.status !== 'paid') refTxt = b.payment === 'villa' ? 'To be paid with the villa bill' : 'To be paid';
    put(ctx, refTxt, L.upiRef[0], L.upiRef[1], L.upiRef[2], 19, { color: b.status === 'paid' ? INK : '#9A3B1F' });
    put(ctx, 'Computer-made e-bill', L.signL[0], L.signL[1], 300, 17, { align: 'center', color: '#55605B' });
    put(ctx, b.staff_name ? 'Made by ' + b.staff_name : '', L.signR[0], L.signR[1], 320, 17, { align: 'center', color: '#55605B' });
    return c;
  }

  // ---------------------------------------------------------------- PDF (JPEG pages, A5) ----------------
  function bytes(s) { var u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; }
  function canvasJpeg(c) {
    return new Promise(function (res) {
      if (c.toBlob) c.toBlob(function (bl) { bl.arrayBuffer().then(function (ab) { res(new Uint8Array(ab)); }); }, 'image/jpeg', 0.9);
      else { var d = atob(c.toDataURL('image/jpeg', 0.9).split(',')[1]); res(bytes(d)); }
    });
  }
  function pdfFrom(jpegs, sizes) {
    var W = 419.53, H = 595.28, parts = [], offs = [], len = 0, n = 2 + jpegs.length * 3;
    function add(x) { var u = typeof x === 'string' ? bytes(x) : x; parts.push(u); len += u.length; }
    function obj(i, body, stream) { offs[i] = len; add(i + ' 0 obj\n' + body + (stream ? '\nstream\n' : '\nendobj\n')); if (stream) { add(stream); add('\nendstream\nendobj\n'); } }
    add('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
    var kids = jpegs.map(function (_, i) { return (3 + i * 3) + ' 0 R'; }).join(' ');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + kids + '] /Count ' + jpegs.length + ' >>');
    jpegs.forEach(function (j, i) {
      var p = 3 + i * 3, cs = 'q ' + W + ' 0 0 ' + H + ' 0 0 cm /Im0 Do Q';
      obj(p, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /Im0 ' + (p + 2) + ' 0 R >> >> /Contents ' + (p + 1) + ' 0 R >>');
      obj(p + 1, '<< /Length ' + cs.length + ' >>', cs);
      obj(p + 2, '<< /Type /XObject /Subtype /Image /Width ' + sizes[i][0] + ' /Height ' + sizes[i][1] + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + j.length + ' >>', j);
    });
    var xref = len, x = 'xref\n0 ' + (n + 1) + '\n0000000000 65535 f \n';
    for (var i = 1; i <= n; i++) x += ('0000000000' + offs[i]).slice(-10) + ' 00000 n \n';
    add(x + 'trailer\n<< /Size ' + (n + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return new Blob(parts, { type: 'application/pdf' });
  }

  /** bill → { pages: [canvas], pdf: Blob, preview: data URL of page 1, filename } */
  function make(b) {
    var fontReady = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('500 22px "Hanken Grotesk"'), document.fonts.load('700 26px "Hanken Grotesk"')]).catch(function () {}) : Promise.resolve();
    return Promise.all([template(), fontReady]).then(function (r) {
      var im = r[0], items = b.items || [], pages = Math.max(1, Math.ceil(items.length / L.rows)), canv = [];
      for (var p = 0; p < pages; p++) canv.push(drawPage(im, b, items.slice(p * L.rows, (p + 1) * L.rows), p + 1, pages, p * L.rows));
      return Promise.all(canv.map(canvasJpeg)).then(function (jp) {
        return { pages: canv, pdf: pdfFrom(jp, canv.map(function (c) { return [c.width, c.height]; })), preview: canv[0].toDataURL('image/jpeg', 0.8),
          filename: 'AP-Villas-Bill-' + String(b.bill_no || 'draft').replace(/[^\w-]/g, '') + '.pdf' };
      });
    });
  }
  window.StaffBill = { make: make, words: words, inr: inr, LAYOUT: L };
})();
