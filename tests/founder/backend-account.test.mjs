// Account settings (FoAccount.gs): passphrase change with an email code, passkeys (WebAuthn ES256 + RS256) verified by the real
// Apps Script code against keys made here with Node's crypto, standing in for a phone's Face ID / fingerprint authenticator.
// node --test tests/founder/
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { makeEnv } from './gas-mock.mjs';

const RP = 'www.apvillasandresorts.in', ORIGIN = 'https://' + RP;
const b64u = b => Buffer.from(b).toString('base64url');
const sha = b => crypto.createHash('sha256').update(b).digest();

// tiny CBOR encoder (ints, byte strings, text, maps) for attestation objects and COSE keys
function cbor(v) {
  const head = (mt, n) => n < 24 ? Buffer.from([mt << 5 | n]) : n < 256 ? Buffer.from([mt << 5 | 24, n]) : Buffer.from([mt << 5 | 25, n >> 8, n & 255]);
  if (typeof v === 'number') return v >= 0 ? head(0, v) : head(1, -1 - v);
  if (Buffer.isBuffer(v)) return Buffer.concat([head(2, v.length), v]);
  if (typeof v === 'string') { const s = Buffer.from(v); return Buffer.concat([head(3, s.length), s]); }
  if (v instanceof Map) return Buffer.concat([head(5, v.size), ...[...v].flatMap(([k, x]) => [cbor(k), cbor(x)])]);
  throw new Error('cbor');
}
function makeKey(kind) {
  if (kind === 'rsa') {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const j = publicKey.export({ format: 'jwk' });
    return { privateKey, cose: new Map([[1, 3], [3, -257], [-1, Buffer.from(j.n, 'base64url')], [-2, Buffer.from(j.e, 'base64url')]]) };
  }
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const j = publicKey.export({ format: 'jwk' });
  return { privateKey, cose: new Map([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(j.x, 'base64url')], [-3, Buffer.from(j.y, 'base64url')]]) };
}
function authData(flags, count, cred) {
  const parts = [sha(RP), Buffer.from([flags]), Buffer.from([count >>> 24, count >> 16 & 255, count >> 8 & 255, count & 255])];
  if (cred) parts.push(Buffer.alloc(16), Buffer.from([cred.id.length >> 8, cred.id.length & 255]), cred.id, cbor(cred.key.cose));
  return Buffer.concat(parts);
}
function register(env, tok, kind = 'ec', opts = {}) {
  const begin = env.api({ action: 'f.pk.reg.begin', token: tok, rp: RP });
  assert.equal(begin.ok, true, begin.error);
  assert.equal(begin.publicKey.authenticatorSelection.userVerification, 'required');
  const key = makeKey(kind), id = crypto.randomBytes(32);
  const cdj = Buffer.from(JSON.stringify({ type: 'webauthn.create', challenge: opts.challenge || begin.publicKey.challenge, origin: opts.origin || ORIGIN }));
  const att = cbor(new Map([['fmt', 'none'], ['attStmt', new Map()], ['authData', authData(opts.flags == null ? 0x45 : opts.flags, 0, { id, key })]]));
  const r = env.api({ action: 'f.pk.reg.finish', token: tok, rp: RP, id: b64u(id), clientDataJSON: b64u(cdj), attestationObject: b64u(att), label: 'Test phone' });
  return { r, key, id };
}
function signIn(env, cred, count, opts = {}) {
  const begin = env.api({ action: 'f.login.pk.begin', rp: RP });
  assert.equal(begin.ok, true, begin.error);
  const cdj = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge: begin.publicKey.challenge, origin: opts.origin || ORIGIN }));
  const ad = authData(opts.flags == null ? 0x05 : opts.flags, count);
  let sig = crypto.sign('sha256', Buffer.concat([ad, sha(cdj)]), cred.key.privateKey);
  if (opts.tamper) { sig = Buffer.from(sig); sig[sig.length - 3] ^= 1; }
  return env.api({ action: 'f.login.pk.finish', rp: RP, id: b64u(cred.id), clientDataJSON: b64u(cdj), authenticatorData: b64u(ad), signature: b64u(sig) });
}

test('passkey (ES256, like Face ID / Touch ID / Android): add, sign in, counter, wrong signature, wrong website, remove', async () => {
  const env = makeEnv({}); env.fo.foSetup();
  const tok = await env.login();
  const reg = register(env, tok);
  assert.equal(reg.r.ok, true, reg.r.error);
  assert.equal(reg.r.passkeys.length, 1);
  assert.ok(env.mails.some(m => /passkey was added/.test(m.subject)), 'the account is told by email');
  const stored = [...env.props.entries()].filter(([k]) => k.startsWith('FO_PK_'));
  assert.equal(stored.length, 1); assert.ok(!/privateKey|"d"/.test(stored[0][1]), 'only the public key is kept');

  const ok = signIn(env, reg, 1);
  assert.equal(ok.ok, true, ok.error); assert.ok(ok.token); assert.equal(ok.user.email, 'founder@example.com'); assert.equal(ok.passkey, true);
  assert.equal(env.api({ action: 'f.data', token: ok.token }).ok, true, 'the passkey session works');

  assert.equal(signIn(env, reg, 1).ok, false, 'counter that did not go up (copied key) is refused');
  assert.equal(signIn(env, reg, 5, { tamper: true }).ok, false, 'a changed signature is refused');
  assert.equal(signIn(env, reg, 6, { origin: 'https://evil.example' }).ok, false, 'another website is refused');
  assert.equal(signIn(env, reg, 7, { flags: 0x01 }).ok, false, 'no fingerprint / face (user verification) is refused');
  assert.equal(signIn(env, reg, 8).ok, true, 'a good sign-in still works after refusals');

  const info = env.api({ action: 'f.account', token: tok });
  assert.equal(info.passkeys.length, 1); assert.ok(info.passkeys[0].last);
  const del = env.api({ action: 'f.pk.delete', token: tok, id: b64u(reg.id) });
  assert.equal(del.ok, true); assert.equal(del.passkeys.length, 0);
  assert.equal(signIn(env, reg, 9).ok, false, 'a removed passkey no longer signs in');
});

test('passkey RS256 (Windows Hello) works; registration refuses a stale challenge, another website and missing user verification', async () => {
  const env = makeEnv({}); env.fo.foSetup();
  const tok = await env.login();
  const rsa = register(env, tok, 'rsa');
  assert.equal(rsa.r.ok, true, rsa.r.error);
  assert.equal(signIn(env, rsa, 3).ok, true);
  assert.equal(register(env, tok, 'ec', { challenge: 'made-up-challenge' }).r.ok, false);
  assert.equal(register(env, tok, 'ec', { origin: 'https://ap-villa.vercel.app' }).r.ok, false);
  assert.equal(register(env, tok, 'ec', { flags: 0x41 }).r.ok, false);
  assert.equal(env.api({ action: 'f.pk.reg.begin', token: tok, rp: 'ap-villa.vercel.app' }).ok, false, 'only the real domain can hold passkeys');
  assert.equal(env.api({ action: 'f.pk.reg.begin', rp: RP }).auth, false, 'adding a passkey needs a signed-in session');
});

test('change passphrase with an email code: other devices signed out, this one stays, old passphrase stops working', async () => {
  const env = makeEnv({}); env.fo.foSetup();
  const tokA = await env.login(), tokB = await env.login();
  const s = env.api({ action: 'f.pass.code.start', token: tokA });
  assert.equal(s.ok, true, s.error);
  const code = (env.mails.filter(m => /passphrase change code/.test(m.subject)).pop().body.match(/is (\d{6})/) || [])[1];
  assert.ok(code);
  assert.equal(env.api({ action: 'f.pass.code.finish', token: tokA, challenge: s.challenge, otp: '000000' === code ? '111111' : '000000', next: 'a brand new long phrase' }).ok, false);
  assert.equal(env.api({ action: 'f.pass.code.finish', token: tokA, challenge: s.challenge, otp: code, next: 'short' }).ok, false);
  const f = env.api({ action: 'f.pass.code.finish', token: tokA, challenge: s.challenge, otp: code, next: 'a brand new long phrase' });
  assert.equal(f.ok, true, f.error); assert.equal(f.ended, 1);
  assert.equal(env.api({ action: 'f.data', token: tokA }).ok, true, 'this device stays signed in');
  assert.equal(env.api({ action: 'f.data', token: tokB }).auth, false, 'the other device is signed out');
  assert.equal(env.api({ action: 'f.pass.code.finish', token: tokA, challenge: s.challenge, otp: code, next: 'another long phrase here' }).ok, false, 'the code works once');
  assert.equal(env.api({ action: 'f.login.start', email: 'founder@example.com', passphrase: 'correct horse battery' }).ok, false, 'old passphrase refused');
  assert.equal(env.api({ action: 'f.login.start', email: 'founder@example.com', passphrase: 'a brand new long phrase' }).ok, true);
});
