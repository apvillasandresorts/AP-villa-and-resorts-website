// Aarti booking register (FoAarti.gs): packages, agents/pandits with commissions, bookings and totals.
// Real Apps Script code, in-memory Google. Sample data only.
// node --test tests/founder/
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

async function ready() {
  const env = makeEnv({ checkins: [] });
  env.fo.foSetup();
  const ft = await env.login();
  const call = (action, body) => env.api(Object.assign({ action, token: ft }, body || {}));
  return { env, ft, call };
}

test('packages: add, rate check, seed names only, switch off when used', async () => {
  const { call } = await ready();
  assert.equal(call('f.aarti.list').packages.length, 0);
  assert.equal(call('f.aarti.pkg.save', { pkg: { name: '' } }).ok, false);
  assert.match(call('f.aarti.pkg.save', { pkg: { name: 'Sample package', rate: 'abc' } }).error, /number/);
  const p = call('f.aarti.pkg.save', { pkg: { name: 'Sample <b>package', aarti: 'Sample aarti', rate: '1,100' } });
  assert.equal(p.ok, true, p.error);
  assert.equal(p.pkg.name, 'Sample bpackage');
  assert.equal(p.pkg.rate, 1100);
  assert.equal(call('f.aarti.pkg.save', { pkg: { name: 'sample bpackage' } }).ok, false, 'no duplicate names');
  const s = call('f.aarti.pkg.seed', { names: ['Sample bpackage', 'Second sample', 'Third sample'] });
  assert.equal(s.added, 2, 'existing name skipped');
  const list = call('f.aarti.list').packages;
  assert.equal(list.length, 3);
  assert.equal(list[1].rate, '', 'seeded rows have no rate');
  const e = call('f.aarti.pkg.save', { pkg: { pkg_id: list[1].pkg_id, name: 'Second sample', rate: 500 } });
  assert.equal(e.pkg.rate, 500);
  assert.equal(call('f.aarti.pkg.delete', { pkg_id: list[2].pkg_id }).deleted, true);
  assert.equal(call('f.aarti.list').packages.length, 2);
});

test('booking via an agent: commission filled per package, totals, settle commission, custom package, edit, delete', async () => {
  const { call, env } = await ready();
  const pkg = call('f.aarti.pkg.save', { pkg: { name: 'Sample package A', rate: 2000 } }).pkg;
  const pkgB = call('f.aarti.pkg.save', { pkg: { name: 'Sample package B', rate: 800 } }).pkg;
  assert.equal(call('f.aarti.partner.save', { partner: { name: 'Sample Agent', kind: 'boss' } }).ok, false, 'kind checked');
  const ag = call('f.aarti.partner.save', { partner: { name: 'Sample Agent', kind: 'agent', phone: '+91 90000 00000', commission: 200, pkg_commissions: { [pkg.pkg_id]: 300, nope: 50 } } });
  assert.equal(ag.ok, true, ag.error);
  assert.deepEqual(ag.partner.pkg_commissions, { [pkg.pkg_id]: 300 }, 'unknown package ignored');
  assert.equal(ag.partner.phone, '+919000000000');
  const pd = call('f.aarti.partner.save', { partner: { name: 'Sample Pandit', kind: 'pandit', commission: 100 } }).partner;

  assert.match(call('f.aarti.save', { booking: { guest_name: 'Guest One', aarti_date: '2026-12-30', pkg_id: pkg.pkg_id, amount: '' } }).error, /amount/i);
  assert.match(call('f.aarti.save', { booking: { guest_name: 'Guest One', aarti_date: '2026-12-30', pkg_id: pkg.pkg_id, amount: 100, commission: 200, partner_id: ag.partner.partner_id } }).error, /more than/);
  assert.match(call('f.aarti.save', { booking: { guest_name: 'Guest One', aarti_date: '2026-12-30', pkg_id: pkg.pkg_id, amount: 100, commission: 20 } }).error, /who earns/);
  assert.match(call('f.aarti.save', { booking: { guest_name: 'Guest One', aarti_date: '2026-12-30', amount: 100 } }).error, /package/);

  const b1 = call('f.aarti.save', { booking: { guest_name: 'Guest One', aarti_date: '2026-12-30', pkg_id: pkg.pkg_id, amount: 2000, partner_id: ag.partner.partner_id, commission: 300, persons: 2, client_id: 'c1' } });
  assert.equal(b1.ok, true, b1.error);
  assert.equal(b1.booking.pkg_name, 'Sample package A');
  assert.equal(b1.booking.partner_kind, 'agent');
  assert.equal(call('f.aarti.save', { booking: { guest_name: 'Guest One', aarti_date: '2026-12-30', pkg_id: pkg.pkg_id, amount: 2000, client_id: 'c1' } }).duplicate, true);
  const b2 = call('f.aarti.save', { booking: { guest_name: 'Guest Two', aarti_date: '2026-12-31', pkg_id: pkgB.pkg_id, amount: 800, partner_id: pd.partner_id, commission: 100, guest_paid: true } }).booking;
  const b3 = call('f.aarti.save', { booking: { guest_name: 'Guest Three', aarti_date: '2027-01-02', custom_name: 'Sample custom puja', aarti: 'Sample', amount: 5100, partner_id: pd.partner_id, commission: 600, save_package: true } });
  assert.equal(b3.ok, true, b3.error);
  assert.ok(b3.booking.pkg_id, 'custom package kept in the list');
  const b4 = call('f.aarti.save', { booking: { guest_name: 'Guest Four', aarti_date: '2027-01-03', custom_name: 'One-off only', amount: 400 } }).booking;
  assert.equal(b4.pkg_id, '');
  assert.equal(b4.commission, 0);

  let l = call('f.aarti.list');
  assert.equal(l.packages.length, 3);
  assert.equal(l.packages.find(p => p.name === 'Sample custom puja').kind, 'custom');
  assert.deepEqual([l.totals.bookings, l.totals.amount, l.totals.commission, l.totals.net, l.totals.commission_due, l.totals.guest_due], [4, 8300, 1000, 7300, 1000, 7500]);
  assert.equal(l.by_partner.find(p => p.name === 'Sample Pandit').due, 700);

  assert.equal(call('f.aarti.paid', { ids: [b2.aarti_id, b3.booking.aarti_id] }).changed, 2);
  l = call('f.aarti.list');
  assert.equal(l.totals.commission_due, 300);
  assert.ok(l.bookings.find(b => b.aarti_id === b2.aarti_id).commission_paid_on);

  // edit: cancel booking 1 → leaves totals
  const ed = call('f.aarti.save', { booking: Object.assign({}, b1.booking, { status: 'cancelled' }) });
  assert.equal(ed.ok, true, ed.error);
  l = call('f.aarti.list');
  assert.deepEqual([l.totals.bookings, l.totals.amount, l.totals.commission_due], [3, 6300, 0]);
  // used packages and partners are switched off, not removed
  assert.equal(call('f.aarti.pkg.delete', { pkg_id: pkg.pkg_id }).switched_off, true);
  assert.equal(call('f.aarti.partner.delete', { partner_id: ag.partner.partner_id }).switched_off, true);
  assert.equal(call('f.aarti.list').partners.find(p => p.partner_id === ag.partner.partner_id).active, false);
  assert.equal(call('f.aarti.delete', { aarti_id: b4.aarti_id }).deleted, true);
  assert.equal(call('f.aarti.list').bookings.length, 3);
  // a viewer can read but not write
  env.setUserRole('viewer');
  assert.equal(call('f.aarti.list').ok, true);
  assert.match(call('f.aarti.save', { booking: { guest_name: 'X', aarti_date: '2027-01-03', custom_name: 'Y', amount: 1 } }).error, /role/);
});
