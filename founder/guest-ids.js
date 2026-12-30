/**
 * AP Villas Founder OS · Guest IDs in the booking drawer (back end: docs/founder-os/FoGuestIds.gs; the caretaker works in staff/ids.js).
 * Shows the e-check-in details, every ID file (sent by the guest or photographed by the caretaker) with who added and checked it,
 * and the caretaker's checks. Managers and the founder open a picture inside Founder OS (fetched from the private Drive folder,
 * never a public link); every view is written to the audit log.
 */
(function () {
  'use strict';
  function U() { return window.FoUI; }
  var TYPES = { 'Aadhaar (masked)': 'Aadhaar (masked)' };
  function drawer(box, b, j) {
    var u = U(), esc = u.esc, when = u.when, $$ = u.$$;
    var g = j.guest_ids;
    if (!g) { box.innerHTML = '<p class="fo-hint">Needs the Founder OS server update (FoGuestIds.gs).</p>'; return; }
    var last = (g.checks || []).slice(-1)[0], bad = (g.files || []).filter(function (f) { return f.check === 'bad'; }).length;
    var head = last ? (last.result === 'complete' ? '<span class="fo-badge fo-badge--ok">All IDs received</span>' : '<span class="fo-badge fo-badge--bad">IDs missing</span>') + ' <small class="fo-hint">checked by ' + esc(last.by) + ' · ' + when(last.at) + (last.note ? ' · ' + esc(last.note) : '') + '</small>'
      : '<span class="fo-badge fo-badge--warn">Not checked by the caretaker yet</span>';
    if (bad) head += ' <span class="fo-badge fo-badge--bad">' + bad + ' not clear</span>';
    // expected vs received: one photo ID per adult; the main guest's front (or passport page), each "other adult" file, each caretaker photo (a back side is not another person)
    var need = Math.max(1, Math.round(Number(b.adults) || 0)), got = (g.files || []).filter(function (f) { return f.source === 'staff' ? f.side !== 'back' : ['id_front', 'passport_page', 'other_ids'].indexOf(f.label) >= 0; }).length;
    head = '<div style="margin-bottom:6px"><b>' + got + ' of ' + need + '</b> adult photo IDs received' + (got < need ? ' · <b style="color:#8A5A00">' + (need - got) + ' to collect at check-in</b> <small class="fo-hint">(the caretaker photographs them in the staff app → Guest IDs)</small>' : '') + '</div>' + head;
    var eci = (g.checkins || []).length ? g.checkins.map(function (c) {
      return '<div class="fo-note" style="margin:8px 0"><b>E-check-in ' + esc(c.ref) + '</b>: ' + esc(c.guest) + ' · ' + esc(c.adults || '?') + ' adults' + (Number(c.children) ? ', ' + esc(c.children) + ' children' : '') +
        (c.id_type ? ' · ' + esc(TYPES[c.id_type] || c.id_type) + ' ending ' + esc(c.id_last4 || '—') : '') + (c.members ? '<br><small class="fo-hint">Other guests: ' + esc(c.members) + '</small>' : '') +
        (c.folder ? '<br><a href="' + esc(c.folder) + '" target="_blank" rel="noopener">Open the Drive folder</a> <small class="fo-hint">(private, your Google account)</small>' : '') + '</div>';
    }).join('') : '<p class="fo-hint">No e-check-in is linked to this booking. Photos the caretaker adds are saved in Drive → AP Villas E-Check-in IDs → "' + esc(b.booking_id) + ' … (staff)".</p>';
    var rows = (g.files || []).map(function (f) {
      var who = f.who === 'other adult' ? 'Other adult' : f.who;
      var chk = f.check === 'ok' ? '<span class="fo-badge fo-badge--ok">clear</span>' : f.check === 'bad' ? '<span class="fo-badge fo-badge--bad">not clear</span>' : '<span class="fo-badge fo-badge--muted">not checked</span>';
      return '<tr><td>' + esc(who) + (f.side && f.side !== 'one' ? ' <small class="fo-hint">' + esc(f.side) + '</small>' : '') + '</td><td>' + esc(f.id_type || '') + '</td><td>' + (f.source === 'staff' ? esc(f.added_by) + ' (staff app)' : 'Guest (e-check-in)') + '<br><small class="fo-hint">' + when(f.added_at) + '</small></td>' +
        '<td>' + chk + (f.check_by ? '<br><small class="fo-hint">' + esc(f.check_by) + ' · ' + when(f.check_at) + '</small>' : '') + (f.note ? '<br><small class="fo-hint">' + esc(f.note) + '</small>' : '') + '</td>' +
        '<td>' + (g.can_view ? '<button class="btn btn--sm" data-gid="' + esc(f.key) + '">View</button>' : '') + '</td></tr>';
    }).join('');
    var log = (g.checks || []).length > 1 ? '<details style="margin-top:8px"><summary class="fo-hint">All checks (' + g.checks.length + ')</summary><ul class="fo-timeline">' + g.checks.slice().reverse().map(function (c) {
      return '<li>' + (c.result === 'complete' ? 'All IDs received' : 'IDs missing') + (c.note ? ': ' + esc(c.note) : '') + ' <small>' + when(c.at) + ' · ' + esc(c.by) + ' · ' + esc(c.files) + ' files</small></li>';
    }).join('') + '</ul></details>' : '';
    box.innerHTML = '<div>' + head + '</div>' + eci +
      (rows ? '<div class="fo-tablewrap"><table class="fo-table"><tr><th>Whose</th><th>Type</th><th>Added by</th><th>Check</th><th></th></tr>' + rows + '</table></div>' : '<p class="fo-hint">No ID files yet.</p>') + log + '<div id="gid-view"></div>';
    $$('[data-gid]', box).forEach(function (btn) {
      btn.onclick = function () {
        var view = box.querySelector('#gid-view'); btn.disabled = true;
        u.api('f.ids.img', { booking_id: b.booking_id, key: btn.dataset.gid }).then(function (r) {
          btn.disabled = false;
          if (!r.ok) return u.toast(r.error || 'Could not open the file.', true);
          if (r.pdf) {
            var bytes = atob(r.pdf), arr = new Uint8Array(bytes.length); for (var i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
            var url = URL.createObjectURL(new Blob([arr], { type: 'application/pdf' }));
            view.innerHTML = '<p><a class="btn btn--sm" href="' + url + '" target="_blank" rel="noopener">Open the PDF</a> <button class="btn btn--sm" data-gidx>Close</button></p>';
          } else view.innerHTML = '<div style="margin-top:10px"><img src="' + r.image + '" alt="Guest ID" style="max-width:100%;max-height:70vh;border-radius:10px;background:#111;display:block">' + (r.preview ? '<small class="fo-hint">Small preview.</small> ' : '') + '<button class="btn btn--sm" data-gidx style="margin-top:6px">Close</button></div>';
          var x = view.querySelector('[data-gidx]'); if (x) x.onclick = function () { view.innerHTML = ''; };
        });
      };
    });
  }
  window.FoGuestIds = { drawer: drawer };
})();
