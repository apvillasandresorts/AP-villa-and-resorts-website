// Morning WhatsApp update for the team (founder/wa-brief.js): message built from the ledger. Made-up guests only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const W = require('../../founder/wa-brief.js');

const UNITS = { 'rudrangan-suites': [['classic', 'Classic'], ['deluxe', 'Deluxe'], ['supreme', 'Supreme']] };
const NAMES = { 'rudrangan-suites': 'Rudrangan suites', 'ap-suite': 'AP Suite' };
const bal = { B1: 4500, B2: 0, B3: null, B4: 1200 };
function base(extra) {
  return Object.assign({
    date: '2027-01-01',
    properties: [{ property_id: 'rudrangan-suites' }, { property_id: 'ap-suite' }],
    guests: [{ guest_id: 'G1', phone: '90000 00001' }, { guest_id: 'G2', phone: '9000000002' }],
    bookings: [
      { booking_id: 'B2', guest_id: 'G2', guest_name: 'Sample Guest Two', property_id: 'rudrangan-suites', unit: 'deluxe', checkin: '2027-01-01', checkout: '2027-01-02', status: 'confirmed' },
      { booking_id: 'B1', guest_id: 'G1', guest_name: 'Sample Guest One', property_id: 'rudrangan-suites', unit: 'classic', checkin: '2027-01-01', checkout: '2027-01-03', status: 'confirmed' },
      { booking_id: 'B3', guest_id: 'G9', guest_name: 'Sample Guest Three', property_id: 'ap-suite', checkin: '2027-01-01', checkout: '2027-01-02', status: 'tentative' },
      { booking_id: 'B4', guest_id: 'G9', guest_name: 'Sample Guest Four', property_id: 'rudrangan-suites', unit: 'supreme', checkin: '2026-12-30', checkout: '2027-01-01', status: 'confirmed' },
      { booking_id: 'B5', guest_id: 'G9', guest_name: 'Cancelled Guest', property_id: 'rudrangan-suites', unit: 'supreme', checkin: '2027-01-01', checkout: '2027-01-02', status: 'cancelled' },
    ],
    unitsOf: pid => UNITS[pid] || [],
    propName: pid => NAMES[pid] || pid,
    balanceOf: b => ({ balance: bal[b.booking_id] === undefined ? 0 : bal[b.booking_id] }),
    checkouts: true, lines: 'Daily line one',
  }, extra || {});
}

test('groups check-ins by villa and suite, in suite order, with phone and what is due', () => {
  const m = W.build(base());
  assert.match(m, /^Rudrangan suites 1 jan\n\n\*Classic unit -\*\n\nSample Guest One - 9000000001 - pending - 4500\/-\n\n\*Deluxe unit -\*\n\nSample Guest Two - 9000000002 - payment complete ✅/);
  assert.match(m, /AP Suite 1 jan\n\nSample Guest Three - no number - amount not set \(not confirmed yet\)/);
  assert.ok(m.indexOf('Rudrangan') < m.indexOf('AP Suite'));
  assert.doesNotMatch(m, /Cancelled Guest/);
});

test('checkouts listed with what is still due; daily lines at the end', () => {
  const m = W.build(base());
  assert.match(m, /\*Aaj checkout -\*\n\nSample Guest Four - Rudrangan suites Supreme - pending - 1200\/-/);
  assert.ok(m.endsWith('Daily line one'));
  assert.doesNotMatch(W.build(base({ checkouts: false })), /checkout -/);
});

test('a day with no check-ins says so; no triple blank lines', () => {
  const m = W.build(base({ date: '2027-01-05', lines: '' }));
  assert.equal(m, '5 jan · aaj koi check-in nahi hai');
  assert.doesNotMatch(W.build(base()), /\n\n\n/);
});

test('a suite stay with no suite allotted still shows up', () => {
  const b = base(); b.bookings[0].unit = '';
  assert.match(W.build(b), /\*Unit abhi tay nahi -\*\n\nSample Guest Two/);
});
