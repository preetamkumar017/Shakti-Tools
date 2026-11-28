/**
 * Financial validation. All arithmetic in integer paise.
 *
 *  Statement:  closing = opening + Σcredit − Σdebit
 *  Running:    balance[i] = balance[i−1] + credit[i] − debit[i]
 *
 * Pure function of (statement, transactions): never mutates its inputs.
 */
import { TXN_STATUS } from './constants.js';
import { fromPaise, toPaise } from './parseUtils.js';
import { detectDuplicates } from './duplicateDetector.js';

const hasAmount = (t) => t.debit !== null && t.credit !== null && Number.isFinite(t.debit) && Number.isFinite(t.credit);

function runningMismatches(seq, openingP) {
  // seq is in chronological order
  const mismatchIds = new Map();
  let checked = 0;
  let skipped = 0;
  let prev = openingP;
  for (const t of seq) {
    if (t.balance === null || !hasAmount(t) || t.errors.length) {
      skipped++;
      prev = t.balance === null ? null : toPaise(t.balance);
      continue;
    }
    const bal = toPaise(t.balance);
    if (prev !== null) {
      checked++;
      const expected = prev + toPaise(t.credit) - toPaise(t.debit);
      if (expected !== bal) mismatchIds.set(t.id, { expected: fromPaise(expected), actual: t.balance, difference: fromPaise(bal - expected) });
    } else {
      skipped++;
    }
    prev = bal;
  }
  return { mismatchIds, checked, skipped };
}

/**
 * @param {object} statement  { openingBalance, closingBalance, openingSource, closingSource, userConfirmed, tableTotals }
 * @param {Array} transactions
 */
export function validateStatement(statement, transactions) {
  const missingDataWarnings = [];
  const list = transactions || [];

  let totalDebitP = 0;
  let totalCreditP = 0;
  for (const t of list) {
    if (hasAmount(t)) {
      totalDebitP += toPaise(t.debit);
      totalCreditP += toPaise(t.credit);
    }
  }

  // --- order detection (some banks list newest first) ---
  const forward = runningMismatches(list, null);
  const reversed = runningMismatches([...list].reverse(), null);
  const isReverse = reversed.checked > 0 && reversed.mismatchIds.size < forward.mismatchIds.size;
  const chrono = isReverse ? [...list].reverse() : list;

  // --- opening balance ---
  let openingBalance = statement?.openingBalance ?? null;
  let openingSource = openingBalance !== null ? (statement?.openingSource || 'statement') : 'missing';
  if (openingBalance === null) {
    const first = chrono.find((t) => t.balance !== null && hasAmount(t) && !t.errors.length);
    if (first && first === chrono[0]) {
      openingBalance = fromPaise(toPaise(first.balance) - toPaise(first.credit) + toPaise(first.debit));
      openingSource = 'derived';
      missingDataWarnings.push('Opening balance not found in the statement — derived from the first transaction. The closing balance check is partial.');
    } else {
      missingDataWarnings.push('Opening balance not found in the statement.');
    }
  }

  // --- closing balance ---
  let closingBalance = statement?.closingBalance ?? null;
  let closingSource = closingBalance !== null ? (statement?.closingSource || 'statement') : 'missing';
  if (closingBalance === null) {
    const last = chrono[chrono.length - 1];
    if (last && last.balance !== null) {
      closingBalance = last.balance;
      closingSource = 'derived';
      missingDataWarnings.push('Closing balance not found in the statement — taken from the last transaction balance.');
    } else {
      missingDataWarnings.push('Closing balance not found in the statement.');
    }
  }

  const running = runningMismatches(chrono, openingBalance === null ? null : toPaise(openingBalance));

  let calculatedClosing = null;
  let difference = null;
  let closingCheck = 'unavailable';
  if (openingBalance !== null) {
    calculatedClosing = fromPaise(toPaise(openingBalance) + totalCreditP - totalDebitP);
    if (closingBalance !== null) {
      difference = fromPaise(toPaise(closingBalance) - toPaise(calculatedClosing));
      const pass = toPaise(difference) === 0;
      closingCheck = !pass ? 'fail' : (openingSource === 'derived' || closingSource === 'derived') ? 'partial' : 'pass';
    }
  }

  // --- statement totals row (if the PDF printed one) ---
  const totalsCheck = [];
  const tt = statement?.tableTotals;
  if (tt) {
    if (tt.debit !== null && toPaise(tt.debit) !== totalDebitP) totalsCheck.push(`Statement total debit ${tt.debit} ≠ extracted total ${fromPaise(totalDebitP)}`);
    if (tt.credit !== null && toPaise(tt.credit) !== totalCreditP) totalsCheck.push(`Statement total credit ${tt.credit} ≠ extracted total ${fromPaise(totalCreditP)}`);
  }

  const tc = statement?.tableCounts;
  if (tc) {
    const dr = list.filter((t) => t.transactionType === 'debit').length;
    const cr = list.filter((t) => t.transactionType === 'credit').length;
    if (tc.debit !== null && tc.debit !== dr) totalsCheck.push(`Statement shows ${tc.debit} debit entries, extracted ${dr}`);
    if (tc.credit !== null && tc.credit !== cr) totalsCheck.push(`Statement shows ${tc.credit} credit entries, extracted ${cr}`);
  }
  const totalsVerified = !!(tt || tc) && totalsCheck.length === 0;

  // --- duplicates ---
  const duplicates = detectDuplicates(list);

  // --- per transaction ---
  const byId = {};
  const counts = { verified: 0, review: 0, failed: 0 };
  for (const t of list) {
    const issues = [];
    for (const e of t.errors) issues.push({ level: 'error', message: e });
    const mm = running.mismatchIds.get(t.id);
    if (mm) issues.push({ level: 'error', message: `Balance mismatch: expected ${mm.expected.toFixed(2)}, statement shows ${mm.actual.toFixed(2)} (diff ${mm.difference.toFixed(2)})` });
    const dup = duplicates.get(t.id);
    if (dup) issues.push({ level: 'warning', message: dup.likelyExtraction ? 'Duplicate — same date, amount, reference, narration and balance (likely extracted twice)' : 'Possible duplicate — same date, type, amount, reference and narration' });
    for (const w of t.warnings) issues.push({ level: 'warning', message: w });

    const failed = issues.some((i) => i.level === 'error');
    const status = failed ? TXN_STATUS.FAILED : t.isVerified ? TXN_STATUS.VERIFIED : TXN_STATUS.REVIEW;
    counts[status]++;
    byId[t.id] = { status, issues, isDuplicate: !!dup, duplicateOf: dup?.duplicateOf || [], balanceMismatch: mm || null };
  }

  const checksPass = (closingCheck === 'pass' || closingCheck === 'partial') && running.mismatchIds.size === 0 && counts.failed === 0 && totalsCheck.length === 0 && list.length > 0;
  let statementStatus = TXN_STATUS.REVIEW;
  if (closingCheck === 'fail' || counts.failed > 0 || totalsCheck.length) statementStatus = TXN_STATUS.FAILED;
  else if (checksPass && statement?.userConfirmed && counts.verified === list.length) statementStatus = TXN_STATUS.VERIFIED;

  return {
    openingBalance,
    openingSource,
    closingBalance,
    closingSource,
    totalDebit: fromPaise(totalDebitP),
    totalCredit: fromPaise(totalCreditP),
    calculatedClosing,
    difference,
    closingCheck,
    running: { checked: running.checked, skipped: running.skipped, mismatches: running.mismatchIds.size, order: isReverse ? 'reverse' : 'chronological' },
    totalsCheck,
    totalsVerified,
    duplicateCount: duplicates.size,
    missingDataWarnings,
    byId,
    counts,
    canConfirm: checksPass,
    statementStatus
  };
}
