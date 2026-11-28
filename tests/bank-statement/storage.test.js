import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

class MemoryStorage {
  constructor() { this.m = new Map(); this.limit = Infinity; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) {
    const size = [...this.m.entries()].reduce((s, [kk, vv]) => s + (kk === k ? 0 : vv.length), 0) + v.length;
    if (size > this.limit) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
    this.m.set(k, String(v));
  }
  removeItem(k) { this.m.delete(k); }
}
globalThis.localStorage = new MemoryStorage();

const storage = await import('../../src/utils/bankStatement/storage.js');
const { STORAGE_KEYS, PARSER_VERSION } = await import('../../src/utils/bankStatement/constants.js');

const makeConversion = (id, n = 3) => ({
  statement: { id, bankId: 'sbi', bankName: 'SBI', fileName: `${id}.pdf`, fileSize: 1, maskedAccount: 'XXXX1234', accountHolder: 'SECRET NAME', periodFrom: '2026-11-01', periodTo: '2026-11-30', processedAt: new Date().toISOString(), parserVersion: PARSER_VERSION },
  transactions: Array.from({ length: n }, (_, i) => ({ id: `${id}_t${i}`, narration: 'x'.repeat(50), rawText: 'RAW LINE TEXT', debit: 1, credit: 0, balance: 1, warnings: [], errors: [] })),
  report: { warnings: [], columns: [], lineReport: { total: 1, counts: {}, unparsed: [], skipped: [{ text: 'skip' }] } },
  verificationStatus: 'review'
});

beforeEach(() => { globalThis.localStorage = new MemoryStorage(); });

test('save + load round trip; sensitive fields are not stored', () => {
  const res = storage.saveConversion(makeConversion('s1'));
  assert.equal(res.ok, true);
  const raw = localStorage.getItem(STORAGE_KEYS.DRAFTS);
  assert.ok(!raw.includes('SECRET NAME'), 'holder name not persisted');
  assert.ok(!raw.includes('RAW LINE TEXT'), 'raw text not persisted');
  assert.ok(!raw.includes('%PDF'), 'no PDF bytes');
  const d = storage.loadDraft('s1');
  assert.equal(d.transactions.length, 3);
  assert.equal(d.statement.accountHolder, '');
  assert.equal(storage.getHistory()[0].transactionCount, 3);
  assert.equal(localStorage.getItem(STORAGE_KEYS.PARSER_VERSION), JSON.stringify(PARSER_VERSION));
});

test('corrupted JSON is handled and the key reset', () => {
  localStorage.setItem(STORAGE_KEYS.HISTORY, '{not json');
  assert.deepEqual(storage.getHistory(), []);
  assert.equal(localStorage.getItem(STORAGE_KEYS.HISTORY), null);
  localStorage.setItem(STORAGE_KEYS.DRAFTS, '[[[');
  assert.equal(storage.loadDraft('x'), null);
  localStorage.setItem(STORAGE_KEYS.SETTINGS, 'oops');
  assert.equal(storage.getSettings().pageSize, 50);
});

test('quota errors evict oldest drafts, history keeps metadata', () => {
  storage.saveConversion(makeConversion('old', 20));
  storage.saveConversion(makeConversion('mid', 20));
  localStorage.limit = localStorage.getItem(STORAGE_KEYS.DRAFTS).length + 2500;
  const res = storage.saveConversion(makeConversion('new', 20));
  assert.equal(res.draftSaved, true);
  assert.ok(res.evicted >= 1);
  const hist = storage.getHistory();
  assert.equal(hist.length, 3);
  assert.equal(hist.find((h) => h.id === 'old').draftSaved, false);
  assert.equal(storage.loadDraft('old'), null);
  assert.ok(storage.loadDraft('new'));
});

test('quota error on the only draft: reported, not thrown', () => {
  localStorage.limit = 50;
  const res = storage.saveConversion(makeConversion('big', 50));
  assert.equal(res.draftSaved, false);
  assert.equal(res.ok, false);
});

test('delete one and clear all', () => {
  storage.saveConversion(makeConversion('a'));
  storage.saveConversion(makeConversion('b'));
  assert.equal(storage.deleteConversion('a').length, 1);
  assert.equal(storage.loadDraft('a'), null);
  storage.clearAllConversions();
  assert.deepEqual(storage.getHistory(), []);
  assert.equal(storage.loadDraft('b'), null);
});

test('older parser version is flagged on reopen', () => {
  const c = makeConversion('v0');
  c.statement.parserVersion = '0.9.0';
  storage.saveConversion(c);
  assert.equal(storage.loadDraft('v0').olderParser, true);
});
