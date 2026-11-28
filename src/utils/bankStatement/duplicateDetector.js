/**
 * Duplicate detection — warnings only, nothing is removed.
 * Key: date | type | amount | reference | narration. (Reference alone is not enough:
 * banks often post CGST and SGST charges with the same amount and reference.)
 * If the balance also matches, the pair is most likely the same row extracted twice.
 */
import { normKey, toPaise } from './parseUtils.js';

function keyOf(t) {
  const amount = t.transactionType === 'debit' ? t.debit : t.credit;
  if (!t.transactionDate || !t.transactionType || amount === null || amount === undefined) return null;
  const ref = normKey(t.referenceNumber);
  const narr = normKey(t.narration);
  return `${t.transactionDate}|${t.transactionType}|${toPaise(amount)}|${ref}|${narr}`;
}

/**
 * @returns {Map<string, { duplicateOf: string[], likelyExtraction: boolean }>}
 */
export function detectDuplicates(transactions) {
  const groups = new Map();
  for (const t of transactions) {
    const k = keyOf(t);
    if (!k) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  const out = new Map();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    for (const t of list) {
      const others = list.filter((o) => o.id !== t.id);
      const likelyExtraction = others.some((o) => o.balance !== null && t.balance !== null && toPaise(o.balance) === toPaise(t.balance));
      out.set(t.id, { duplicateOf: others.map((o) => o.id), likelyExtraction });
    }
  }
  return out;
}
