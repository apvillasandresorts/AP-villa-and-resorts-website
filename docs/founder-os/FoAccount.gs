/**
 * AP Villas Founder OS · account settings (added to the e-check-in Apps Script project; routes in FoCore.gs).
 *
 * 1. Change your passphrase with an email code: no current passphrase needed. A 6-digit code goes to the account's own email;
 *    with it the new passphrase is set, every OTHER device is signed out and the account is told by email.
 * 2. Passkeys (Face ID, Touch ID / fingerprint, Windows Hello, an Android or iPhone screen lock): WebAuthn, verified here.
 *    The private key never leaves the person's device; this file keeps only the PUBLIC key, its id, a label and a sign-in counter,
 *    in Script Properties (FO_PK_*). A passkey sign-in needs the device AND its fingerprint / face / screen lock (user verification
 *    "required"), so it stands in for passphrase + email code. Only on www.apvillasandresorts.in (the passkey's "relying party").
 *    Signatures: ES256 (P-256 ECDSA) and RS256 (RSA PKCS#1 v1.5), checked with BigInt arithmetic (no outside service).
 * Nothing secret lives in this file (the repo is public).
 */
const FO_ACC = {
  RP_NAME: 'AP Villas Founder OS',
  RP_IDS: ['www.apvillasandresorts.in'],   // 'localhost' too, only when Script Property FO_PASSKEY_LOCALHOST is '1' (local preview / tests)
  PK_MAX: 10,                  // passkeys per account
  PK_CHALLENGE_S: 300,         // a passkey ceremony must finish within 5 minutes
  PK_FAILS_PER_HOUR: 30,       // failed passkey sign-ins per hour, all together, before passkey sign-in pauses
  PK_BEGINS_PER_HOUR: 120,
  CHANGE_TTL_S: 600,
};

// ---------------------------------------------------------------- bytes ----------------
const FO_B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function foB64uDec_(s) {
  s = String(s || '').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const out = []; let buf = 0, bits = 0;
  for (let i = 0; i < s.length; i++) {
    const v = FO_B64.indexOf(s.charAt(i)); if (v < 0) throw new Error('bad base64');
    buf = (buf << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 255); }
  }
  return out;
}
function foB64uEnc_(b) {
  let s = '', i = 0;
  for (; i + 2 < b.length; i += 3) { const n = ((b[i] & 255) << 16) | ((b[i + 1] & 255) << 8) | (b[i + 2] & 255); s += FO_B64[n >> 18 & 63] + FO_B64[n >> 12 & 63] + FO_B64[n >> 6 & 63] + FO_B64[n & 63]; }
  if (b.length - i === 1) { const n = (b[i] & 255) << 16; s += FO_B64[n >> 18 & 63] + FO_B64[n >> 12 & 63]; }
  else if (b.length - i === 2) { const n = ((b[i] & 255) << 16) | ((b[i + 1] & 255) << 8); s += FO_B64[n >> 18 & 63] + FO_B64[n >> 12 & 63] + FO_B64[n >> 6 & 63]; }
  return s;
}
function foSigned_(b) { return b.map(x => { x &= 255; return x > 127 ? x - 256 : x; }); }
function foUnsigned_(b) { return b.map(x => x & 255); }
function foSha256_(b) { return foUnsigned_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, foSigned_(b))); }
function foUtf8Bytes_(s) { return foUnsigned_(Utilities.newBlob(String(s)).getBytes()); }
function foUtf8Str_(b) { return Utilities.newBlob(foSigned_(b)).getDataAsString('UTF-8'); }
function foBytesEq_(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= (a[i] & 255) ^ (b[i] & 255); return d === 0; }
function foBig_(b) { let h = '0x'; for (let i = 0; i < b.length; i++) h += ('0' + (b[i] & 255).toString(16)).slice(-2); return b.length ? BigInt(h) : BigInt(0); }

/** Minimal CBOR reader (RFC 8949) for WebAuthn attestation objects and COSE keys. Returns [value, nextOffset]. Byte strings stay byte arrays. */
function foCbor_(b, o) {
  o = o || 0;
  const ib = b[o++], mt = ib >> 5, ai = ib & 31;
  let len = ai;
  if (ai === 24) len = b[o++];
  else if (ai === 25) { len = b[o] * 256 + b[o + 1]; o += 2; }
  else if (ai === 26) { len = ((b[o] * 256 + b[o + 1]) * 256 + b[o + 2]) * 256 + b[o + 3]; o += 4; }
  else if (ai === 27) { len = 0; for (let i = 0; i < 8; i++) len = len * 256 + b[o + i]; o += 8; }
  else if (ai > 27) throw new Error('CBOR form not supported');
  if (mt === 0) return [len, o];
  if (mt === 1) return [-1 - len, o];
  if (mt === 2) return [b.slice(o, o + len), o + len];
  if (mt === 3) return [foUtf8Str_(b.slice(o, o + len)), o + len];
  if (mt === 4) { const a = []; for (let i = 0; i < len; i++) { const r = foCbor_(b, o); a.push(r[0]); o = r[1]; } return [a, o]; }
  if (mt === 5) { const m = {}; for (let i = 0; i < len; i++) { const k = foCbor_(b, o); const v = foCbor_(b, k[1]); m[String(k[0])] = v[0]; o = v[1]; } return [m, o]; }
  if (mt === 7) return [ai === 20 ? false : ai === 21 ? true : null, o];
  throw new Error('CBOR type not supported');
}

// ---------------------------------------------------------------- signatures ----------------
const FO_P256 = (() => {
  const B = BigInt;
  return {
    p: B('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff'),
    n: B('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551'),
    b: B('0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b'),
    gx: B('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'),
    gy: B('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5'),
  };
})();
function foMod_(a, m) { const r = a % m; return r < BigInt(0) ? r + m : r; }
function foModPow_(b, e, m) { let r = BigInt(1); b = foMod_(b, m); const Z = BigInt(0), O = BigInt(1), T = BigInt(2); while (e > Z) { if (e & O) r = (r * b) % m; e = e / T; b = (b * b) % m; } return r; }
function foModInv_(a, m) { return foModPow_(a, m - BigInt(2), m); }   // m is prime (p or n)
// Jacobian points [X, Y, Z]; Z = 0 is the point at infinity. Curve a = -3.
function foPDbl_(P) {
  const p = FO_P256.p, Z0 = BigInt(0); const X = P[0], Y = P[1], Z = P[2];
  if (Z === Z0 || Y === Z0) return [BigInt(1), BigInt(1), Z0];
  const delta = Z * Z % p, gamma = Y * Y % p, beta = X * gamma % p;
  const alpha = BigInt(3) * foMod_(X - delta, p) % p * ((X + delta) % p) % p;
  const X3 = foMod_(alpha * alpha - BigInt(8) * beta, p);
  const Z3 = foMod_((Y + Z) * (Y + Z) - gamma - delta, p);
  const Y3 = foMod_(alpha * foMod_(BigInt(4) * beta - X3, p) - BigInt(8) * gamma % p * gamma, p);
  return [X3, Y3, Z3];
}
function foPAdd_(P, Q) {
  const p = FO_P256.p, Z0 = BigInt(0);
  if (P[2] === Z0) return Q; if (Q[2] === Z0) return P;
  const Z1Z1 = P[2] * P[2] % p, Z2Z2 = Q[2] * Q[2] % p;
  const U1 = P[0] * Z2Z2 % p, U2 = Q[0] * Z1Z1 % p, S1 = P[1] * Q[2] % p * Z2Z2 % p, S2 = Q[1] * P[2] % p * Z1Z1 % p;
  if (U1 === U2) return S1 === S2 ? foPDbl_(P) : [BigInt(1), BigInt(1), Z0];
  const H = foMod_(U2 - U1, p), R = foMod_(S2 - S1, p), HH = H * H % p, HHH = HH * H % p, V = U1 * HH % p;
  const X3 = foMod_(R * R - HHH - BigInt(2) * V, p);
  const Y3 = foMod_(R * foMod_(V - X3, p) - S1 * HHH, p);
  const Z3 = H * P[2] % p * Q[2] % p;
  return [X3, Y3, Z3];
}
/** u1·G + u2·Q in one pass (Shamir's trick). */
function foPMul2_(u1, G, u2, Q) {
  const GQ = foPAdd_(G, Q); let R = [BigInt(1), BigInt(1), BigInt(0)];
  const bits = Math.max(u1.toString(2).length, u2.toString(2).length), s1 = u1.toString(2).padStart(bits, '0'), s2 = u2.toString(2).padStart(bits, '0');
  for (let i = 0; i < bits; i++) {
    R = foPDbl_(R);
    const a = s1.charAt(i) === '1', c = s2.charAt(i) === '1';
    if (a && c) R = foPAdd_(R, GQ); else if (a) R = foPAdd_(R, G); else if (c) R = foPAdd_(R, Q);
  }
  return R;
}
function foOnCurve_(x, y) { const p = FO_P256.p; return foMod_(y * y - (x * x % p * x - BigInt(3) * x + FO_P256.b), p) === BigInt(0); }
/** DER ECDSA signature → [r, s]. */
function foDerSig_(sig) {
  let o = 0; if (sig[o++] !== 0x30) throw new Error('bad signature');
  let L = sig[o++]; if (L & 0x80) { o += (L & 0x7f); }
  const part = () => { if (sig[o++] !== 0x02) throw new Error('bad signature'); const n = sig[o++]; const v = sig.slice(o, o + n); o += n; return foBig_(v); };
  return [part(), part()];
}
function foEs256Verify_(pub, msg, sig) {
  const n = FO_P256.n, Z0 = BigInt(0);
  const x = foBig_(foB64uDec_(pub.x)), y = foBig_(foB64uDec_(pub.y));
  if (!foOnCurve_(x, y)) return false;
  let rs; try { rs = foDerSig_(sig); } catch (e) { return false; }
  const r = rs[0], s = rs[1];
  if (r <= Z0 || r >= n || s <= Z0 || s >= n) return false;
  const e = foBig_(foSha256_(msg)), w = foModInv_(s, n);
  const X = foPMul2_(e * w % n, [FO_P256.gx, FO_P256.gy, BigInt(1)], r * w % n, [x, y, BigInt(1)]);
  if (X[2] === Z0) return false;
  const zi = foModInv_(X[2], FO_P256.p), ax = X[0] * zi % FO_P256.p * zi % FO_P256.p;
  return ax % n === r;
}
function foRs256Verify_(pub, msg, sig) {
  const nb = foB64uDec_(pub.n), N = foBig_(nb), E = foBig_(foB64uDec_(pub.e)), k = nb[0] === 0 ? nb.length - 1 : nb.length;
  if (k < 256 || sig.length !== k) return false;   // 2048-bit RSA or bigger
  let m = foModPow_(foBig_(sig), E, N).toString(16); while (m.length < k * 2) m = '0' + m;
  const want = '0001' + 'ff'.repeat(k - 3 - 51) + '00' + '3031300d060960864801650304020105000420' + foBytesHex_(foSha256_(msg));
  return m === want;
}

// ---------------------------------------------------------------- passkey store (Script Properties) ----------------
function foPkKey_(credId) { return 'FO_PK_' + foHmac_('pk:' + credId).slice(0, 40); }
function foPkAll_() {
  const all = PropertiesService.getScriptProperties().getProperties();
  return Object.keys(all).filter(k => k.indexOf('FO_PK_') === 0).map(k => { try { const v = JSON.parse(all[k]); return v && v.cred && v.email ? Object.assign({ _k: k }, v) : null; } catch (e) { return null; } }).filter(Boolean);
}
function foPkOf_(email) { return foPkAll_().filter(c => c.email === email); }
function foPkPublic_(c) { return { id: c.cred, label: c.name || 'Passkey', created: c.created ? new Date(c.created).toISOString() : '', last: c.last ? new Date(c.last).toISOString() : '', alg: c.alg === -7 ? 'ES256' : 'RS256' }; }
function foUserHandle_(email) { return foB64uEnc_(foUtf8Bytes_(foHmac_('uh:' + email).slice(0, 32))); }
function foRpOk_(rp) {
  rp = String(rp || '');
  if (FO_ACC.RP_IDS.indexOf(rp) >= 0) return rp;
  if (rp === 'localhost' && PropertiesService.getScriptProperties().getProperty('FO_PASSKEY_LOCALHOST') === '1') return rp;
  return '';
}
function foOriginOk_(origin, rp) {
  if (rp === 'localhost') return /^https?:\/\/localhost(:\d+)?$/.test(String(origin));
  return origin === 'https://' + rp;
}
function foPkChallenge_(info) {
  const chal = foRandom_() + foRandom_();
  CacheService.getScriptCache().put('FO_PKC_' + foHmac_('pkc:' + chal).slice(0, 40), JSON.stringify(Object.assign({ created: Date.now() }, info)), FO_ACC.PK_CHALLENGE_S + 30);
  return chal;
}
/** Takes the challenge (one use only). */
function foPkTakeChallenge_(chal) {
  const c = CacheService.getScriptCache(), key = 'FO_PKC_' + foHmac_('pkc:' + String(chal || '')).slice(0, 40), raw = c.get(key);
  if (!raw) return null; c.remove(key);
  const info = JSON.parse(raw); if (Date.now() - info.created > FO_ACC.PK_CHALLENGE_S * 1000) return null;
  return info;
}
/** Parses and checks clientDataJSON; returns the bytes. */
function foPkClient_(b64, type, rp) {
  const bytes = foB64uDec_(b64), cd = JSON.parse(foUtf8Str_(bytes));
  if (cd.type !== type) throw new Error('wrong ceremony');
  if (!foOriginOk_(cd.origin, rp)) throw new Error('wrong website');
  if (cd.crossOrigin === true) throw new Error('cross-origin');
  return { bytes, challenge: String(cd.challenge || '') };
}
/** authenticatorData: rpIdHash(32) flags(1) signCount(4) [attested credential data]. */
function foPkAuthData_(ad, rp) {
  if (ad.length < 37) throw new Error('short authenticator data');
  if (!foBytesEq_(ad.slice(0, 32), foSha256_(foUtf8Bytes_(rp)))) throw new Error('wrong website');
  const flags = ad[32];
  if (!(flags & 0x01)) throw new Error('user not present');
  if (!(flags & 0x04)) throw new Error('fingerprint / face / screen lock was not used');
  return { flags, count: ((ad[33] * 256 + ad[34]) * 256 + ad[35]) * 256 + ad[36] };
}

// ---------------------------------------------------------------- passkeys: add one (signed in) ----------------
function foPkRegBegin_(b, user) {
  const rp = foRpOk_(b.rp); if (!rp) return { ok: false, error: 'Face ID / fingerprint sign-in works only on www.apvillasandresorts.in.' };
  const mine = foPkOf_(user.email);
  if (mine.length >= FO_ACC.PK_MAX) return { ok: false, error: 'This account already has ' + FO_ACC.PK_MAX + ' passkeys. Remove one first.' };
  const u = foUserLite_(user.email);
  const chal = foPkChallenge_({ kind: 'reg', email: user.email, rp });
  return { publicKey: {
    challenge: chal, rp: { name: FO_ACC.RP_NAME, id: rp },
    user: { id: foUserHandle_(user.email), name: user.email, displayName: (u && u.name) || user.email },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    timeout: 120000, attestation: 'none',
    authenticatorSelection: { userVerification: 'required', residentKey: 'preferred', requireResidentKey: false },
    excludeCredentials: mine.map(c => ({ type: 'public-key', id: c.cred })),
  } };
}
function foPkRegFinish_(b, user) {
  try {
    const rp = foRpOk_(b.rp); if (!rp) return { ok: false, error: 'Face ID / fingerprint sign-in works only on www.apvillasandresorts.in.' };
    const cd = foPkClient_(b.clientDataJSON, 'webauthn.create', rp);
    const ch = foPkTakeChallenge_(cd.challenge);
    if (!ch || ch.kind !== 'reg' || ch.email !== user.email || ch.rp !== rp) return { ok: false, error: 'This request has expired. Please try again.' };
    const att = foCbor_(foB64uDec_(b.attestationObject))[0], ad = foUnsigned_(att.authData || []);
    const a = foPkAuthData_(ad, rp);
    if (!(a.flags & 0x40)) throw new Error('no key in the answer');
    const idLen = ad[53] * 256 + ad[54], credId = ad.slice(55, 55 + idLen), cose = foCbor_(ad, 55 + idLen)[0];
    const cred = foB64uEnc_(credId);
    if (!idLen || idLen > 1023 || cred !== String(b.id || '').replace(/=+$/, '')) throw new Error('key id does not match');
    let pub, alg = cose['3'];
    if (alg === -7 && cose['1'] === 2 && cose['-1'] === 1) pub = { x: foB64uEnc_(cose['-2']), y: foB64uEnc_(cose['-3']) };
    else if (alg === -257 && cose['1'] === 3) pub = { n: foB64uEnc_(cose['-1']), e: foB64uEnc_(cose['-2']) };
    else return { ok: false, error: 'This device offered a key type Founder OS does not accept.' };
    if (alg === -7 && !foOnCurve_(foBig_(foB64uDec_(pub.x)), foBig_(foB64uDec_(pub.y)))) throw new Error('bad key');
    const p = PropertiesService.getScriptProperties();
    if (p.getProperty(foPkKey_(cred))) return { ok: false, error: 'This passkey is already added.' };
    const label = String(b.label || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40) || 'Passkey';
    p.setProperty(foPkKey_(cred), JSON.stringify({ email: user.email, cred, alg, pub, count: a.count, name: label, created: Date.now(), last: 0 }));
    foAudit_(user.email, 'passkey_added', label, 'ok');
    foAccMail_(user.email, 'AP Villas Founder OS: a passkey was added', 'A passkey ("' + label + '") was added to your Founder OS account on ' + foAccWhen_() + ' IST. You can now sign in on that device with its fingerprint, face or screen lock.\n\nIf this was not you, sign in, open Settings → Security, remove it and choose "Sign out everywhere".');
    return { ok: true, passkeys: foPkOf_(user.email).map(foPkPublic_) };
  } catch (e) {
    foAudit_(user.email, 'passkey_add_failed', String(e && e.message || e).slice(0, 120), 'denied');
    return { ok: false, error: 'The passkey could not be added (' + String(e && e.message || e).slice(0, 80) + '). Please try again.' };
  }
}
function foPkDelete_(b, user) {
  const id = String(b.id || ''), all = foPkAll_(), c = all.find(x => x.cred === id);
  const mineOk = c && (c.email === user.email || (FO.ROLES[user.role] || 0) >= FO.ROLES.founder);
  if (!mineOk) return { ok: false, error: 'Passkey not found.' };
  PropertiesService.getScriptProperties().deleteProperty(c._k);
  foAudit_(user.email, 'passkey_removed', (c.email !== user.email ? c.email + ': ' : '') + (c.name || ''), 'ok');
  return { ok: true, passkeys: foPkOf_(user.email).map(foPkPublic_) };
}
function foAccountInfo_(b, user) {
  const u = foUser_(user.email), out = { passkeys: foPkOf_(user.email).map(foPkPublic_), passSetAt: (u && u.pass_set_at) || '' };
  if ((FO.ROLES[user.role] || 0) >= FO.ROLES.founder) out.team = foPkAll_().filter(c => c.email !== user.email).map(c => Object.assign(foPkPublic_(c), { email: c.email }));
  return out;
}

// ---------------------------------------------------------------- passkeys: sign in (public) ----------------
function foPasskeyLoginApi_(b) {
  const a = String(b.action || '');
  if (a === 'f.login.pk.begin') return foPkLoginBegin_(b);
  if (a === 'f.login.pk.finish') return foPkLoginFinish_(b);
  return { ok: false, error: 'Unknown action.' };
}
function foPkLoginBegin_(b) {
  const rp = foRpOk_(b.rp); if (!rp) return { ok: false, error: 'Face ID / fingerprint sign-in works only on www.apvillasandresorts.in.' };
  if (foCounter_('FO_PKBEGIN', 3600) > FO_ACC.PK_BEGINS_PER_HOUR) return { ok: false, error: 'Too many sign-in attempts. Please wait a while.' };
  if (foCounterValue_('FO_PKFAIL') >= FO_ACC.PK_FAILS_PER_HOUR) return { ok: false, error: 'Passkey sign-in is paused for up to an hour after repeated failures. Use your passphrase.' };
  const email = String(b.email || '').trim().toLowerCase().slice(0, 120);
  const allow = email ? foPkOf_(email).map(c => ({ type: 'public-key', id: c.cred })) : [];
  return { ok: true, publicKey: { challenge: foPkChallenge_({ kind: 'auth', rp }), rpId: rp, timeout: 120000, userVerification: 'required', allowCredentials: allow } };
}
function foPkLoginFinish_(b) {
  const generic = { ok: false, error: 'That passkey did not work. Try again or use your passphrase.' };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    if (foCounterValue_('FO_PKFAIL') >= FO_ACC.PK_FAILS_PER_HOUR) return { ok: false, error: 'Passkey sign-in is paused for up to an hour after repeated failures. Use your passphrase.' };
    const rp = foRpOk_(b.rp); if (!rp) return { ok: false, error: 'Face ID / fingerprint sign-in works only on www.apvillasandresorts.in.' };
    const p = PropertiesService.getScriptProperties(), id = String(b.id || '').replace(/=+$/, ''), raw = id && p.getProperty(foPkKey_(id));
    let cd;
    try { cd = foPkClient_(b.clientDataJSON, 'webauthn.get', rp); } catch (e) { foPkFail_('', e.message); return generic; }
    const ch = foPkTakeChallenge_(cd.challenge);
    if (!ch || ch.kind !== 'auth' || ch.rp !== rp) { foPkFail_('', 'expired challenge'); return { ok: false, error: 'This sign-in request has expired. Please try again.' }; }
    if (!raw) { foPkFail_('', 'unknown passkey'); return { ok: false, error: 'This passkey is not linked to Founder OS any more. Sign in with your passphrase and add it again in Settings → Security.' }; }
    const c = JSON.parse(raw);
    if (b.userHandle && b.userHandle !== foUserHandle_(c.email)) { foPkFail_(c.email, 'user handle mismatch'); return generic; }
    const ad = foB64uDec_(b.authenticatorData); let a;
    try { a = foPkAuthData_(ad, rp); } catch (e) { foPkFail_(c.email, e.message); return generic; }
    const msg = ad.concat(foSha256_(cd.bytes)), sig = foB64uDec_(b.signature);
    const good = c.alg === -7 ? foEs256Verify_(c.pub, msg, sig) : c.alg === -257 ? foRs256Verify_(c.pub, msg, sig) : false;
    if (!good) { foPkFail_(c.email, 'bad signature'); return generic; }
    if ((a.count || c.count) && a.count <= c.count) {   // a counter that did not go up can mean a copied key
      foPkFail_(c.email, 'sign-in counter did not increase');
      foAccMail_(c.email, 'AP Villas Founder OS: a passkey sign-in was refused', 'A sign-in with your passkey "' + (c.name || '') + '" was refused on ' + foAccWhen_() + ' IST because its counter did not go up, which can mean the key was copied. Remove that passkey in Settings → Security and add it again.');
      return generic;
    }
    const u = foUser_(c.email); if (!u) { foPkFail_(c.email, 'account not active'); return generic; }
    c.count = a.count; c.last = Date.now(); p.setProperty(foPkKey_(id), JSON.stringify(c));
    const s = foNewSession_(u);
    foAudit_(u.email, 'login', 'passkey (' + (c.name || 'Passkey') + ')', 'ok');
    return { ok: true, token: s.token, user: { email: u.email, name: u.name, role: u.role }, idleMin: FO.SESSION_IDLE_MIN, passkey: true };
  } catch (e) {
    foAudit_('system', 'error', 'passkey sign-in: ' + String(e && e.message || e).slice(0, 200), 'error');
    return generic;
  } finally { lock.releaseLock(); }
}
function foPkFail_(email, why) { foCounter_('FO_PKFAIL', 3600); foAudit_(email || '(passkey)', 'login_failed', 'passkey: ' + why, 'denied'); }

// ---------------------------------------------------------------- change passphrase with an email code (signed in) ----------------
function foPassCodeStart_(b, user) {
  if (foCounter_('FO_OTPSENDS', 3600) > FO.OTP_SENDS_PER_HOUR) return { ok: false, error: 'Too many codes sent. Please wait an hour.' };
  const id = foRandom_(), otp = foOtp_();
  CacheService.getScriptCache().put('FO_CC_' + id, JSON.stringify({ email: user.email, digest: foHmac_('chg:' + id + ':' + otp), tries: 0, created: Date.now() }), FO_ACC.CHANGE_TTL_S + 30);
  foAccMail_(user.email, 'Your AP Villas passphrase change code', 'Your code to change your Founder OS passphrase is ' + otp + '\n\nIt expires in 10 minutes and works once. Requested ' + foAccWhen_() + ' IST from a signed-in device.\nIf you did not ask for this, someone may be signed in as you: open Founder OS → Settings → Security and choose "Sign out everywhere".');
  foAudit_(user.email, 'otp_sent', 'passphrase change', 'ok');
  return { ok: true, challenge: id, to: foMask_(user.email), expiresIn: FO_ACC.CHANGE_TTL_S };
}
function foPassCodeFinish_(b, user, sess) {
  const key = 'FO_CC_' + String(b.challenge || ''), cache = CacheService.getScriptCache();
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const raw = cache.get(key);
    if (!raw) return { ok: false, error: 'This code has expired or was already used. Ask for a new one.', restart: true };
    const ch = JSON.parse(raw);
    if (ch.email !== user.email || Date.now() - ch.created > FO_ACC.CHANGE_TTL_S * 1000) { cache.remove(key); return { ok: false, error: 'This code has expired. Ask for a new one.', restart: true }; }
    const next = String(b.next || '');
    if (next.length < FO.PASS_MIN) return { ok: false, error: 'Choose at least ' + FO.PASS_MIN + ' characters.' };
    const otp = String(b.otp || '').replace(/\D/g, '');
    if (otp.length !== 6 || !foSafeEqual_(foHmac_('chg:' + String(b.challenge) + ':' + otp), ch.digest)) {
      ch.tries++; foAudit_(user.email, 'otp_failed', 'passphrase change, try ' + ch.tries, 'denied');
      if (ch.tries >= FO.OTP_MAX_TRIES) { cache.remove(key); return { ok: false, error: 'Too many wrong codes. Ask for a new one.', restart: true }; }
      cache.put(key, JSON.stringify(ch), Math.max(30, FO_ACC.CHANGE_TTL_S - Math.floor((Date.now() - ch.created) / 1000)));
      return { ok: false, error: 'That code is not right. ' + (FO.OTP_MAX_TRIES - ch.tries) + ' tries left.' };
    }
    cache.remove(key);
    const u = foUser_(user.email); foSetPass_(u, next);
    const p = PropertiesService.getScriptProperties(); let n = 0;   // every OTHER device signs out; this one stays signed in
    foSessionKeys_().forEach(k => { if (k === sess.key) return; const s = JSON.parse(p.getProperty(k) || '{}'); if (s.email === user.email) { p.deleteProperty(k); n++; } });
    foForgetDevices_(user.email);
    foAudit_(user.email, 'passphrase_change', 'with email code; ' + n + ' other sessions ended', 'ok');
    foAccMail_(user.email, 'AP Villas Founder OS: your passphrase was changed', 'Your Founder OS passphrase was changed with an email code on ' + foAccWhen_() + ' IST. Every other signed-in device was signed out.\n\nIf this was not you, someone can read this mailbox: change your email password first, then reset the passphrase.');
    return { ok: true, ended: n };
  } finally { lock.releaseLock(); }
}

function foAccWhen_() { return Utilities.formatDate(new Date(), FO.TZ, 'd MMM yyyy, h:mm a'); }
function foAccMail_(to, subject, body) { try { MailApp.sendEmail({ to, name: 'AP Villas Founder OS', subject, body }); } catch (e) { foAudit_('system', 'error', 'account mail: ' + String(e && e.message || e).slice(0, 120), 'error'); } }

function foAccountRoutes_() {
  return {
    'f.account': [foAccountInfo_, 'viewer'],
    'f.pk.reg.begin': [foPkRegBegin_, 'viewer'], 'f.pk.reg.finish': [foPkRegFinish_, 'viewer'], 'f.pk.delete': [foPkDelete_, 'viewer'],
    'f.pass.code.start': [foPassCodeStart_, 'viewer'], 'f.pass.code.finish': [foPassCodeFinish_, 'viewer'],
  };
}
