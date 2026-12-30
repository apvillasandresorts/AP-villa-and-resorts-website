// "New e-check-in" owner email (FoCheckinMail.gs): AP Villas style, Founder OS buttons, IDs expected vs received. Sample data only.
// node --test tests/founder/
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv } from './gas-mock.mjs';

const F = { guest_name: 'Sample Guest <b>', phone: '9000000000', email: '', villa: 'AP Suite', checkin_date: '2027-01-15', checkout_date: '2027-01-18', nights: '3', adults: '10', children: '3',
  booking_source: 'Direct (WhatsApp / phone / website)', payment_status: 'Partly paid (advance)', total_amount: '23000', amount_paid: '11000', balance_due: '12000', id_type: 'Driving licence', id_last4: '0000', nationality: 'Indian' };
const L = labels => labels.map(label => ({ label }));

test('counts one photo ID per adult: main front + each other-adult file; back side and vouchers are not people', () => {
  const { fo } = makeEnv({});
  const c = fo.foEcmCount_(['ID-front', 'ID-back', 'Other-adult-ID', 'Other-adult-ID', 'Payment-screenshot'], 10, false);
  assert.equal(c.expected, 10); assert.equal(c.received, 3); assert.equal(c.missing, 7); assert.equal(c.back, true); assert.equal(c.payment, true);
  const p = fo.foEcmCount_(['Passport', 'Visa'], 2, true);
  assert.equal(p.received, 1); assert.equal(p.missing, 1); assert.equal(p.visa, true);
  assert.equal(fo.foEcmCount_([], 0, false).expected, 1, 'at least the main guest');
});

test('owner email: branded HTML, buttons into Founder OS by reference, missing IDs handed to the caretaker, escaped values', () => {
  const env = makeEnv({});
  env.fo.foEcmOwnerMail_(F, 'ECI-261228-TEST', L(['ID-front', 'ID-back', 'Other-adult-ID', 'Other-adult-ID']), 'https://drive.google.com/drive/folders/SAMPLE', 4);
  const m = env.mails.pop();
  assert.match(m.subject, /^New e-check-in: Sample Guest <b> · AP Suite · .+ · IDs 3\/10$/);
  assert.ok(m.htmlBody.includes('#1F4D3A') && m.htmlBody.includes('#B88A2C'), 'green and gold');
  ['open', 'edit', 'fix', 'pay', 'ids'].forEach(a => assert.ok(m.htmlBody.includes('/founder/#/checkin/ECI-261228-TEST/' + a), a + ' button'));
  assert.match(m.htmlBody, /3 of 10/); assert.match(m.htmlBody, /7 to collect/); assert.match(m.htmlBody, /collected at check-in/);
  assert.ok(m.htmlBody.includes('https://wa.me/919000000000?text='), 'ready WhatsApp message to the guest');
  assert.ok(!m.htmlBody.includes('Sample Guest <b>') && m.htmlBody.includes('Sample Guest &lt;b&gt;'), 'guest text is escaped');
  assert.match(m.body, /Photo IDs: 3 of 10 received, 7 to collect/);
});

test('complete IDs and a payment that does not add up', () => {
  const env = makeEnv({});
  env.fo.foEcmOwnerMail_(Object.assign({}, F, { adults: '2', balance_due: '5000' }), 'ECI-X', L(['ID-front', 'Other-adult-ID']), '', 2);
  const m = env.mails.pop();
  assert.doesNotMatch(m.subject, /IDs/); assert.match(m.htmlBody, /complete/); assert.match(m.htmlBody, /does not add up/);
  assert.doesNotMatch(m.htmlBody, /Ask guest on WhatsApp/);
});
