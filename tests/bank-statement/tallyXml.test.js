import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTallyVouchersXml, buildTallyLedgersXml, escapeXml, parseLedgerRules, pickLedger, validateTallyOptions } from '../../src/utils/bankStatement/exporters/tallyXmlExporter.js';
import { normalizeRawRow } from '../../src/utils/bankStatement/transactionNormalizer.js';
import { validateStatement } from '../../src/utils/bankStatement/balanceValidator.js';

const OPTS = { company: 'Test Co & Sons', bankLedger: 'HDFC Bank CA', debitLedger: 'Bank Suspense Dr', creditLedger: 'Bank Suspense Cr', paymentType: 'Payment', receiptType: 'Receipt', rulesText: 'SALARY => Salary Payable\nGST => GST Charges\n', includeReference: true };

const row = (o) => normalizeRawRow({ dateText: '01/11/2026', narration: 'X', reference: '', debitText: '', creditText: '', balanceText: '1', ...o });

/** Minimal well-formedness check: every element closes in order, no stray "&" or "<". */
function assertWellFormed(xml) {
  const stack = [];
  const re = /<(\/?)([A-Za-z_][\w.:-]*)([^>]*?)(\/?)>/g;
  let m;
  while ((m = re.exec(xml))) {
    if (m[4]) continue;
    if (m[1]) assert.equal(stack.pop(), m[2], `closing </${m[2]}>`);
    else stack.push(m[2]);
  }
  assert.deepEqual(stack, [], 'all tags closed');
  const text = xml.replace(/<[^>]+>/g, '');
  assert.ok(!/&(?!(amp|lt|gt|quot|apos|#x[0-9A-F]+);)/.test(text), 'all & escaped');
  // eslint-disable-next-line no-control-regex
  assert.ok(/^[\x09\x0A\x0D\x20-\x7E]*$/.test(xml), 'pure ASCII');
}

test('escapeXml: markup, quotes, control chars and non-ASCII', () => {
  assert.equal(escapeXml(`A&B <x> "q" 'a'`), 'A&amp;B &lt;x&gt; &quot;q&quot; &apos;a&apos;');
  assert.equal(escapeXml('₹ 5'), '&#x20B9; 5');
  assert.equal(escapeXml('a\u0001b'), 'ab');
});

test('ledger rules: parsing, errors, first match wins, defaults by type', () => {
  const { rules, errors } = parseLedgerRules('# comment\nSALARY => Salary Payable\nrent = Rent\nbad line\nGST: GST Charges');
  assert.equal(rules.length, 3);
  assert.equal(errors.length, 1);
  const d = row({ narration: 'NEFT SALARY OCT', debitText: '100' });
  assert.equal(pickLedger(d, rules, OPTS), 'Salary Payable');
  assert.equal(pickLedger(row({ narration: 'UPI misc', debitText: '1' }), rules, OPTS), 'Bank Suspense Dr');
  assert.equal(pickLedger(row({ narration: 'UPI misc', creditText: '1' }), rules, OPTS), 'Bank Suspense Cr');
});

test('options validation', () => {
  assert.deepEqual(validateTallyOptions(OPTS), []);
  assert.ok(validateTallyOptions({ ...OPTS, bankLedger: ' ' }).length);
  assert.ok(validateTallyOptions({ ...OPTS, debitLedger: 'hdfc bank ca' }).some((e) => /cannot also be/.test(e)));
});

test('vouchers: Payment/Receipt, Tally sign convention, dates, narration, skipping failed rows', () => {
  const pay = row({ dateText: '05/11/2026', narration: 'NEFT SALARY <OCT> & BONUS', reference: 'UTR1', debitText: '25,000.50', balanceText: '75,000' });
  const rec = row({ dateText: '06/11/2026', narration: 'IMPS from client', creditText: '1,000', balanceText: '76,000' });
  const bad = row({ dateText: '', debitText: '10', balanceText: '1' });
  const v = validateStatement({}, [pay, rec, bad]);
  const out = buildTallyVouchersXml([pay, rec, bad], v.byId, OPTS);
  assert.equal(out.included, 2);
  assert.deepEqual(out.skipped, [{ index: 3, reason: 'Failed validation' }]);
  assertWellFormed(out.xml);

  const [v1, v2] = out.xml.split('<VOUCHER ').slice(1);
  assert.match(v1, /VCHTYPE="Payment"/);
  assert.match(v1, /<DATE>20261105<\/DATE>/);
  assert.match(v1, /<NARRATION>NEFT SALARY &lt;OCT&gt; &amp; BONUS \| Ref: UTR1<\/NARRATION>/);
  assert.match(v1, /<LEDGERNAME>Salary Payable<\/LEDGERNAME>\s*<ISDEEMEDPOSITIVE>Yes<\/ISDEEMEDPOSITIVE>\s*<AMOUNT>-25000\.50<\/AMOUNT>/);
  assert.match(v1, /<LEDGERNAME>HDFC Bank CA<\/LEDGERNAME>\s*<ISDEEMEDPOSITIVE>No<\/ISDEEMEDPOSITIVE>\s*<AMOUNT>25000\.50<\/AMOUNT>/);

  assert.match(v2, /VCHTYPE="Receipt"/);
  assert.match(v2, /<LEDGERNAME>HDFC Bank CA<\/LEDGERNAME>\s*<ISDEEMEDPOSITIVE>Yes<\/ISDEEMEDPOSITIVE>\s*<AMOUNT>-1000\.00<\/AMOUNT>/);
  assert.match(v2, /<LEDGERNAME>Bank Suspense Cr<\/LEDGERNAME>\s*<ISDEEMEDPOSITIVE>No<\/ISDEEMEDPOSITIVE>\s*<AMOUNT>1000\.00<\/AMOUNT>/);

  assert.match(out.xml, /<SVCURRENTCOMPANY>Test Co &amp; Sons<\/SVCURRENTCOMPANY>/);
  assert.deepEqual(out.ledgersUsed.sort(), ['Bank Suspense Cr', 'Salary Payable']);
});

test('every voucher balances (sum of AMOUNTs = 0)', () => {
  const list = [row({ debitText: '0.10' }), row({ creditText: '12,34,567.89' }), row({ debitText: '999.99' })];
  const out = buildTallyVouchersXml(list, validateStatement({}, list).byId, OPTS);
  for (const vch of out.xml.split('<VOUCHER ').slice(1)) {
    const sum = [...vch.matchAll(/<AMOUNT>(-?[\d.]+)<\/AMOUNT>/g)].reduce((s, m) => s + Math.round(parseFloat(m[1]) * 100), 0);
    assert.equal(sum, 0);
  }
});

test('company tag omitted when blank; ledger masters file', () => {
  const t = row({ debitText: '5' });
  const out = buildTallyVouchersXml([t], validateStatement({}, [t]).byId, { ...OPTS, company: '' });
  assert.ok(!out.xml.includes('SVCURRENTCOMPANY'));
  const m = buildTallyLedgersXml(['Bank Suspense Dr', 'Bank Suspense Dr', ' Rent '], 'Co');
  assert.equal(m.count, 2);
  assertWellFormed(m.xml);
  assert.match(m.xml, /<REPORTNAME>All Masters<\/REPORTNAME>/);
  assert.match(m.xml, /<LEDGER NAME="Rent" ACTION="Create">[\s\S]*<PARENT>Suspense A\/c<\/PARENT>/);
});
