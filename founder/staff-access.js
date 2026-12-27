/**
 * AP Villas Founder OS · what each caretaker can see and do in the staff app (People & HR → Staff app → Logins & settings).
 * One row per caretaker, one switch per feature; each tap saves at once. Back end: docs/founder-os/FoStaffAccess.gs, which also
 * enforces the switches on the server (data not sent, actions refused), so hiding is not only on the phone.
 */
(function () {
  'use strict';
  var U = window.FoUI;
  var KEYS = [
    ['simple', 'Easy home + Hindi voice', 'Big picture buttons, "आज का काम" read aloud. Off: the older list screen.'],
    ['guests', 'Number of guests', 'Adults / children on each stay. Room-ready quantities (water, towels) still show.'],
    ['call', 'Call guests', 'The Call button. With Call and WhatsApp both off, the guest\'s number is not sent to his phone.'],
    ['whatsapp', 'WhatsApp guests', 'Introduction, e-check-in link and breakfast menu by WhatsApp.'],
    ['calendar', 'Calendar', 'Calendar and bookings further ahead. Off: only today\'s stays and tomorrow\'s arrivals.'],
    ['money', 'Collect money', 'Cash / UPI received and the "₹ to collect" amounts.'],
    ['bills', 'Make bills', 'Restaurant and service bills.'],
    ['supplies', 'Supplies & bill claims', 'Ask for supplies, claim bills he paid himself.'],
  ];
  function esc(s) { return U.esc(s); }
  function view(el, d) {
    if (!el) return;
    var acc = d.access || {}, logins = (d.logins || []).filter(function (l) { return l.role !== 'manager'; });
    if (!d.access_keys) { el.innerHTML = '<div class="fo-card"><h3>What each caretaker can see and do</h3><p class="fo-hint">Needs the Founder OS server update: paste FoStaffAccess.gs as a new file at the end of the Apps Script project, then deploy a new version.</p></div>'; return; }
    var head = '<tr><th>Caretaker</th>' + KEYS.map(function (k) { return '<th title="' + esc(k[2]) + '" style="text-align:center;min-width:86px">' + esc(k[1]) + '</th>'; }).join('') + '<th></th></tr>';
    var rows = logins.map(function (l) {
      var a = acc[l.login_id] || {}, off = KEYS.filter(function (k) { return a[k[0]] === false; }).map(function (k) { return k[0]; });
      return '<tr><td><b>' + esc(l.name) + '</b><br><span class="fo-hint">' + esc(l.login_id) + (l.status !== 'active' ? ' · turned off' : '') + '</span></td>' + KEYS.map(function (k) {
        return '<td style="text-align:center"><label style="display:inline-flex;padding:8px;cursor:pointer"><input type="checkbox" data-acc="' + esc(l.login_id) + '|' + k[0] + '"' + (a[k[0]] === false ? '' : ' checked') + ' aria-label="' + esc(k[1] + ' for ' + l.name) + '" style="width:22px;height:22px"></label></td>';
      }).join('') + '<td><a class="btn btn--sm" target="_blank" rel="noopener" href="/staff/?demo=1' + (off.length ? '&off=' + off.join(',') : '') + '" data-demo="' + esc(l.login_id) + '">See his screen (demo)</a></td></tr>';
    }).join('');
    el.innerHTML = '<div class="fo-card"><h3>What each caretaker can see and do <small>ticked = he has it · saves when you tap · works on his next refresh</small></h3>' +
      (logins.length ? '<div class="fo-tablewrap"><table class="fo-table"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table></div>' : '<div class="fo-empty">No caretaker logins yet. Add one below.</div>') +
      '<ul class="fo-hint" style="margin:10px 0 0;padding-left:18px">' + KEYS.map(function (k) { return '<li><b>' + esc(k[1]) + ':</b> ' + esc(k[2]) + '</li>'; }).join('') + '</ul>' +
      '<p class="fo-hint">These are checked on the server too: what is off is not sent to his phone, and the app refuses those actions. "See his screen" opens the demo with sample guests and the same switches.</p></div>';
    U.$$('[data-acc]', el).forEach(function (c) {
      c.onchange = function () {
        var p = c.dataset.acc.split('|'), id = p[0], cur = Object.assign({}, acc[id] || {});
        cur[p[1]] = c.checked;
        c.disabled = true;
        U.api('f.staffadmin.access.save', { login_id: id, access: cur }).then(function (j) {
          c.disabled = false;
          if (!j.ok) { c.checked = !c.checked; return U.toast(j.error === 'Unknown action.' ? 'This needs the Founder OS server update (FoStaffAccess.gs).' : (j.error || 'Could not save'), true); }
          d.access = j.all || d.access; acc = d.access;
          var name = (logins.filter(function (l) { return l.login_id === id; })[0] || {}).name || id, k = KEYS.filter(function (x) { return x[0] === p[1]; })[0];
          U.toast((k ? k[1] : p[1]) + (c.checked ? ' on' : ' off') + ' for ' + name);
          var off = KEYS.filter(function (x) { return (acc[id] || {})[x[0]] === false; }).map(function (x) { return x[0]; }), a = U.$('[data-demo="' + id + '"]', el);
          if (a) a.href = '/staff/?demo=1' + (off.length ? '&off=' + off.join(',') : '');
        }, function () { c.disabled = false; c.checked = !c.checked; U.toast('Could not save. Check the internet and try again.', true); });
      };
    });
  }
  window.FoStaffAccess = { view: view, keys: KEYS };
})();
