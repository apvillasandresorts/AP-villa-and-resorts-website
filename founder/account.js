/**
 * AP Villas Founder OS · account settings in the browser: Face ID / fingerprint sign-in (passkeys, WebAuthn) and
 * "change passphrase with an email code". The server (docs/founder-os/FoAccount.gs) checks everything; this file only
 * talks to the device's own passkey prompt and passes the answers on. The private key never leaves the device.
 */
var FoAccount = (function () {
  'use strict';
  var RP_OK = { 'www.apvillasandresorts.in': 1, localhost: 1 };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toBuf(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
  function toB64u(buf) { var u = new Uint8Array(buf), s = ''; for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function supported() { return !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext !== false); }
  function rpHere() { return RP_OK[location.hostname] ? location.hostname : ''; }
  function available() { return supported() && !!rpHere(); }
  function deviceLabel() {
    var ua = navigator.userAgent || '';
    return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android phone' : /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : 'This device';
  }
  function friendly(err) {
    var n = err && err.name;
    if (n === 'NotAllowedError') return 'The fingerprint / face prompt was closed or timed out.';
    if (n === 'InvalidStateError') return 'This device already has a passkey for Founder OS.';
    if (n === 'SecurityError') return 'Passkeys work only on www.apvillasandresorts.in.';
    if (n === 'NotSupportedError') return 'This browser cannot make a passkey.';
    return (err && err.message) || 'Something went wrong.';
  }

  /** Sign in with a passkey. api(action, body) → Promise of the server's JSON. Resolves with the server's sign-in answer. */
  function signIn(api, email) {
    if (!available()) return Promise.resolve({ ok: false, error: 'Face ID / fingerprint sign-in works only on www.apvillasandresorts.in in a recent browser.' });
    return api('f.login.pk.begin', { rp: rpHere(), email: email || undefined }).then(function (j) {
      if (!j.ok) return j;
      var o = j.publicKey;
      var pk = { challenge: toBuf(o.challenge), rpId: o.rpId, timeout: o.timeout, userVerification: o.userVerification,
        allowCredentials: (o.allowCredentials || []).map(function (c) { return { type: 'public-key', id: toBuf(c.id) }; }) };
      return navigator.credentials.get({ publicKey: pk }).then(function (cred) {
        var r = cred.response;
        return api('f.login.pk.finish', { rp: rpHere(), id: toB64u(cred.rawId), clientDataJSON: toB64u(r.clientDataJSON), authenticatorData: toB64u(r.authenticatorData),
          signature: toB64u(r.signature), userHandle: r.userHandle && r.userHandle.byteLength ? toB64u(r.userHandle) : undefined });
      }, function (err) { return { ok: false, error: friendly(err) }; });
    });
  }
  function addPasskey(api) {
    return api('f.pk.reg.begin', { rp: rpHere() }).then(function (j) {
      if (!j.ok) return j;
      var o = j.publicKey;
      var pk = { challenge: toBuf(o.challenge), rp: o.rp, user: { id: toBuf(o.user.id), name: o.user.name, displayName: o.user.displayName },
        pubKeyCredParams: o.pubKeyCredParams, timeout: o.timeout, attestation: o.attestation, authenticatorSelection: o.authenticatorSelection,
        excludeCredentials: (o.excludeCredentials || []).map(function (c) { return { type: 'public-key', id: toBuf(c.id) }; }) };
      return navigator.credentials.create({ publicKey: pk }).then(function (cred) {
        return api('f.pk.reg.finish', { rp: rpHere(), id: toB64u(cred.rawId), clientDataJSON: toB64u(cred.response.clientDataJSON), attestationObject: toB64u(cred.response.attestationObject), label: deviceLabel() });
      }, function (err) { return { ok: false, error: friendly(err) }; });
    });
  }

  function loginButton() {
    if (!supported()) return '';
    return '<button type="button" class="btn btn--block fo-pk-btn" id="fo-pk-login"' + (rpHere() ? '' : ' disabled title="Works on www.apvillasandresorts.in"') + '>' +
      '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 11v3M8.5 7.5a5 5 0 0 1 8.5 3.5v2M7 11v1a5 5 0 0 0 1.5 3.6M12 3a8 8 0 0 1 8 8v1M4 12v-1a8 8 0 0 1 2.3-5.6M15.5 15.5A5 5 0 0 1 14 18M11 21a8 8 0 0 0 6.9-4"/></svg> ' +
      'Sign in with Face ID / fingerprint</button>';
  }

  /** Two cards appended to Settings → Security. U = { api, toast, when, ago, signedOut }. */
  function securityCards(body, U) {
    var wrap = document.createElement('div'); wrap.className = 'fo-grid fo-grid--2'; wrap.style.marginTop = '16px';
    wrap.innerHTML = '<div class="fo-card"><h3>Face ID / fingerprint sign-in</h3>' +
      '<p class="fo-hint">Add a passkey on your phone or laptop, then sign in with its fingerprint, face or screen lock: no passphrase and no email code. ' +
      'The key stays on the device; Founder OS keeps only its public half.</p><div id="pk-list" class="fo-hint">Loading…</div>' +
      (available() ? '<button class="btn btn--primary" id="pk-add">Add this device</button>' : '<div class="fo-note">' + (supported() ? 'Open Founder OS on www.apvillasandresorts.in to add a passkey.' : 'This browser cannot use passkeys. Use Safari, Chrome or Edge on a recent phone or computer.') + '</div>') +
      '<div class="fo-msg" id="pk-msg"></div></div>' +
      '<div class="fo-card"><h3>Forgot your current passphrase?</h3><p class="fo-hint">Change it with a 6-digit code sent to your email instead. Other devices are signed out; this one stays signed in.</p>' +
      '<div id="pc-step1"><button class="btn" id="pc-send">Email me a code</button></div>' +
      '<div id="pc-step2" hidden><label class="fo-field">6-digit code<input class="fo-otp" id="pc-otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></label>' +
      '<label class="fo-field">New passphrase (12+ characters)<input type="password" id="pc-n" autocomplete="new-password"></label>' +
      '<label class="fo-field">Repeat new passphrase<input type="password" id="pc-n2" autocomplete="new-password"></label>' +
      '<button class="btn btn--primary" id="pc-go">Change passphrase</button></div><div class="fo-msg" id="pc-msg"></div></div>';
    body.appendChild(wrap);
    var list = wrap.querySelector('#pk-list'), pm = wrap.querySelector('#pk-msg');
    function show(keys, team) {
      list.innerHTML = (keys.length ? keys.map(function (k) { return '<div class="fo-kv"><span><b>' + esc(k.label) + '</b> · added ' + esc(U.when(k.created)) + '</span><span>' + (k.last ? 'used ' + esc(U.ago(k.last)) : 'not used yet') + ' <button class="btn btn--sm" data-pk-del="' + esc(k.id) + '">Remove</button></span></div>'; }).join('') : 'No passkeys yet.') +
        (team && team.length ? '<p class="fo-hint" style="margin-top:10px">Team passkeys</p>' + team.map(function (k) { return '<div class="fo-kv"><span>' + esc(k.email) + ' · ' + esc(k.label) + '</span><span><button class="btn btn--sm" data-pk-del="' + esc(k.id) + '">Remove</button></span></div>'; }).join('') : '');
      Array.prototype.forEach.call(list.querySelectorAll('[data-pk-del]'), function (b) {
        b.onclick = function () { if (!confirm('Remove this passkey? That device will need the passphrase again.')) return; b.disabled = true; U.api('f.pk.delete', { id: b.dataset.pkDel }).then(function (j) { if (!j.ok) { U.toast(j.error, true); b.disabled = false; return; } refresh(); U.toast('Passkey removed'); }); };
      });
    }
    function refresh() { U.api('f.account').then(function (j) { if (!j.ok) { list.textContent = j.error === 'Unknown action.' ? 'Needs the Founder OS server update (FoAccount.gs).' : j.error; return; } show(j.passkeys || [], j.team); }); }
    refresh();
    var add = wrap.querySelector('#pk-add');
    if (add) add.onclick = function () {
      pm.className = 'fo-msg'; pm.textContent = ''; add.disabled = true;
      addPasskey(U.api).then(function (j) { add.disabled = false; if (!j.ok) { pm.textContent = j.error; return; } pm.className = 'fo-msg ok'; pm.textContent = 'Added. Next time, tap “Sign in with Face ID / fingerprint”.'; show(j.passkeys || []); refresh(); })
        .catch(function (e) { add.disabled = false; pm.textContent = friendly(e); });
    };
    var ch = null, cm = wrap.querySelector('#pc-msg');
    wrap.querySelector('#pc-send').onclick = function () {
      var b = this; b.disabled = true; cm.className = 'fo-msg'; cm.textContent = '';
      U.api('f.pass.code.start').then(function (j) { b.disabled = false; if (!j.ok) { cm.textContent = j.error; return; } ch = j.challenge; wrap.querySelector('#pc-step2').hidden = false; b.textContent = 'Send a new code'; cm.className = 'fo-msg ok'; cm.textContent = 'Code sent to ' + j.to + '. It works for 10 minutes.'; wrap.querySelector('#pc-otp').focus(); });
    };
    wrap.querySelector('#pc-go').onclick = function () {
      var otp = wrap.querySelector('#pc-otp').value.replace(/\D/g, ''), n = wrap.querySelector('#pc-n').value;
      cm.className = 'fo-msg';
      if (otp.length !== 6) { cm.textContent = 'Enter the 6-digit code.'; return; }
      if (n.length < 12) { cm.textContent = 'Choose at least 12 characters.'; return; }
      if (n !== wrap.querySelector('#pc-n2').value) { cm.textContent = 'The new passphrases do not match.'; return; }
      var b = this; b.disabled = true;
      U.api('f.pass.code.finish', { challenge: ch, otp: otp, next: n }).then(function (j) {
        b.disabled = false;
        if (!j.ok) { cm.textContent = j.error; if (j.restart) wrap.querySelector('#pc-step2').hidden = true; return; }
        Array.prototype.forEach.call(wrap.querySelectorAll('input'), function (i) { i.value = ''; });
        wrap.querySelector('#pc-step2').hidden = true; cm.className = 'fo-msg ok'; cm.textContent = 'Passphrase changed. ' + (j.ended ? j.ended + ' other device' + (j.ended === 1 ? ' was' : 's were') + ' signed out.' : '');
      });
    };
  }
  return { supported: supported, available: available, signIn: signIn, addPasskey: addPasskey, loginButton: loginButton, securityCards: securityCards };
})();
