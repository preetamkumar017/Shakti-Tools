/**
 * TallyPrime XML export (BETA — not yet verified by importing into TallyPrime).
 *
 * Produces Tally's standard XML import envelope (Gateway › Import › Transactions):
 *   bank withdrawal → Payment voucher  (counter ledger Dr, bank ledger Cr)
 *   bank deposit    → Receipt voucher  (bank ledger Dr, counter ledger Cr)
 * Tally sign convention: a debit entry has ISDEEMEDPOSITIVE=Yes and a negative AMOUNT,
 * a credit entry has ISDEEMEDPOSITIVE=No and a positive AMOUNT.
 *
 * Ledgers must already exist in the Tally company with exactly these names, or be
 * created first with the optional ledger-masters XML (buildTallyLedgersXml).
 * Non-ASCII characters are written as numeric character references, so the file is
 * plain ASCII and independent of encoding settings.
 */

export function escapeXml(value) {
  /* eslint-disable no-control-regex -- stripping/encoding control characters is the point */
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/[^\x09\x0A\x0D\x20-\x7E]/gu, (ch) => `&#x${ch.codePointAt(0).toString(16).toUpperCase()};`);
  /* eslint-enable no-control-regex */
}

const tallyDate = (iso) => iso.replace(/-/g, ''); // YYYYMMDD
const amt = (n) => n.toFixed(2);

/**
 * Parse ledger rules, one per line:  KEYWORD => Ledger Name
 * (also accepts "=" or ":" as separator). Blank lines and lines starting with # are ignored.
 * @returns {{ rules: Array<{keyword:string, ledger:string}>, errors: string[] }}
 */
export function parseLedgerRules(text) {
  const rules = [];
  const errors = [];
  String(text || '').split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const m = line.match(/^(.+?)\s*(=>|=|:)\s*(.+)$/);
    if (!m || !m[1].trim() || !m[3].trim()) {
      errors.push(`Rule line ${i + 1} is not "KEYWORD => Ledger Name": ${line}`);
      return;
    }
    rules.push({ keyword: m[1].trim().toLowerCase(), ledger: m[3].trim() });
  });
  return { rules, errors };
}

/** First rule whose keyword appears in the narration (or reference) wins; else the default ledger. */
export function pickLedger(txn, rules, defaults) {
  const hay = `${txn.narration || ''} ${txn.referenceNumber || ''}`.toLowerCase();
  const hit = rules.find((r) => hay.includes(r.keyword));
  if (hit) return hit.ledger;
  return txn.transactionType === 'debit' ? defaults.debitLedger : defaults.creditLedger;
}

export function validateTallyOptions(o) {
  const errors = [];
  if (!o.bankLedger?.trim()) errors.push('Bank ledger name is required (exactly as in Tally).');
  if (!o.debitLedger?.trim()) errors.push('Default ledger for withdrawals is required.');
  if (!o.creditLedger?.trim()) errors.push('Default ledger for deposits is required.');
  if (!o.paymentType?.trim()) errors.push('Payment voucher type name is required.');
  if (!o.receiptType?.trim()) errors.push('Receipt voucher type name is required.');
  const names = [o.bankLedger, o.debitLedger, o.creditLedger].map((s) => (s || '').trim().toLowerCase());
  if (names[0] && (names[0] === names[1] || names[0] === names[2])) errors.push('The bank ledger cannot also be the default withdrawal/deposit ledger.');
  return errors;
}

function ledgerEntry(name, isDebit, amount) {
  return [
    '      <ALLLEDGERENTRIES.LIST>',
    `       <LEDGERNAME>${escapeXml(name)}</LEDGERNAME>`,
    `       <ISDEEMEDPOSITIVE>${isDebit ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE>`,
    `       <AMOUNT>${isDebit ? '-' : ''}${amt(amount)}</AMOUNT>`,
    '      </ALLLEDGERENTRIES.LIST>'
  ].join('\n');
}

function envelope(reportName, company, body) {
  return [
    '<ENVELOPE>',
    ' <HEADER>',
    '  <TALLYREQUEST>Import Data</TALLYREQUEST>',
    ' </HEADER>',
    ' <BODY>',
    '  <IMPORTDATA>',
    '   <REQUESTDESC>',
    `    <REPORTNAME>${reportName}</REPORTNAME>`,
    ...(company?.trim() ? ['    <STATICVARIABLES>', `     <SVCURRENTCOMPANY>${escapeXml(company.trim())}</SVCURRENTCOMPANY>`, '    </STATICVARIABLES>'] : []),
    '   </REQUESTDESC>',
    '   <REQUESTDATA>',
    body,
    '   </REQUESTDATA>',
    '  </IMPORTDATA>',
    ' </BODY>',
    '</ENVELOPE>',
    ''
  ].join('\n');
}

/**
 * @param {Array} transactions
 * @param {object} statusById   validation.byId
 * @param {object} o            { company, bankLedger, debitLedger, creditLedger, paymentType, receiptType, rulesText, includeReference }
 * @returns {{ xml:string, included:number, skipped:Array<{index:number, reason:string}>, ledgersUsed:string[] }}
 */
export function buildTallyVouchersXml(transactions, statusById, o) {
  const { rules } = parseLedgerRules(o.rulesText);
  const skipped = [];
  const ledgersUsed = new Set();
  const vouchers = [];

  transactions.forEach((t, i) => {
    const status = statusById?.[t.id]?.status;
    const amount = t.transactionType === 'debit' ? t.debit : t.transactionType === 'credit' ? t.credit : null;
    if (status === 'failed') { skipped.push({ index: i + 1, reason: 'Failed validation' }); return; }
    if (!t.transactionDate) { skipped.push({ index: i + 1, reason: 'No date' }); return; }
    if (!amount || !(amount > 0)) { skipped.push({ index: i + 1, reason: 'No debit/credit amount' }); return; }

    const isPayment = t.transactionType === 'debit';
    const counter = pickLedger(t, rules, o);
    ledgersUsed.add(counter);
    const vchType = isPayment ? o.paymentType.trim() : o.receiptType.trim();
    let narration = t.narration || '';
    if (o.includeReference && t.referenceNumber) narration += ` | Ref: ${t.referenceNumber}`;

    const entries = isPayment
      ? [ledgerEntry(counter, true, amount), ledgerEntry(o.bankLedger.trim(), false, amount)]
      : [ledgerEntry(o.bankLedger.trim(), true, amount), ledgerEntry(counter, false, amount)];

    vouchers.push([
      '    <TALLYMESSAGE xmlns:UDF="TallyUDF">',
      `     <VOUCHER VCHTYPE="${escapeXml(vchType)}" ACTION="Create" OBJVIEW="Accounting Voucher View">`,
      `      <DATE>${tallyDate(t.transactionDate)}</DATE>`,
      `      <VOUCHERTYPENAME>${escapeXml(vchType)}</VOUCHERTYPENAME>`,
      `      <PARTYLEDGERNAME>${escapeXml(counter)}</PARTYLEDGERNAME>`,
      `      <NARRATION>${escapeXml(narration)}</NARRATION>`,
      '      <PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>',
      '      <ISINVOICE>No</ISINVOICE>',
      ...entries,
      '     </VOUCHER>',
      '    </TALLYMESSAGE>'
    ].join('\n'));
  });

  return {
    xml: envelope('Vouchers', o.company, vouchers.join('\n')),
    included: vouchers.length,
    skipped,
    ledgersUsed: [...ledgersUsed]
  };
}

/**
 * Optional masters file: creates the given ledgers under a parent group
 * (default "Suspense A/c", a predefined Tally group). Import this BEFORE the vouchers.
 */
export function buildTallyLedgersXml(ledgerNames, company, parent = 'Suspense A/c') {
  const unique = [...new Set(ledgerNames.map((n) => n.trim()).filter(Boolean))];
  const body = unique.map((name) => [
    '    <TALLYMESSAGE xmlns:UDF="TallyUDF">',
    `     <LEDGER NAME="${escapeXml(name)}" ACTION="Create">`,
    '      <NAME.LIST>',
    `       <NAME>${escapeXml(name)}</NAME>`,
    '      </NAME.LIST>',
    `      <PARENT>${escapeXml(parent)}</PARENT>`,
    '     </LEDGER>',
    '    </TALLYMESSAGE>'
  ].join('\n')).join('\n');
  return { xml: envelope('All Masters', company, body), count: unique.length };
}
