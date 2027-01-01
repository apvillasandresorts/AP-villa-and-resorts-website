// Morning WhatsApp update setup (FoWaBrief.gs): one setting, founder only, cleaned. Sample data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

test('f.wa.save keeps a clean setup in Settings and returns it with the settings', async () => {
  const env = makeEnv({}); env.fo.foSetup();
  const token = await env.login();
  const j = env.api({ action: 'f.wa.save', token, config: { lines: 'Line one\r\nLine two', clean: '🧹 Jhadu', group: 'https://chat.whatsapp.com/ABCDEFGHIJKLMNOP', beds: { 'rudrangan-suites|classic': [4, 4], 'ap-suite': ['6', ''], 'bad key!': [1, 1] }, words: { water: '💧 Paani', 'x y': 'no' } } });
  assert.equal(j.ok, true, j.error);
  const w = JSON.parse(j.settings.wa_morning);
  assert.equal(w.lines, 'Line one\nLine two');
  assert.deepEqual(w.beds, { 'rudrangan-suites|classic': [4, 4], 'ap-suite': [6, null] });
  assert.deepEqual(w.words, { water: '💧 Paani' });
  assert.equal(w.group, 'https://chat.whatsapp.com/ABCDEFGHIJKLMNOP');
  const d = env.api({ action: 'f.data', token });
  assert.equal(JSON.parse(d.settings.wa_morning).clean, '🧹 Jhadu', 'reaches the portal on every load');
});

test('f.wa.save refuses a link that is not a WhatsApp group', async () => {
  const env = makeEnv({}); env.fo.foSetup();
  const token = await env.login();
  const j = env.api({ action: 'f.wa.save', token, config: { group: 'https://example.com/x' } });
  assert.equal(j.ok, false);
});
