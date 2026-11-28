/**
 * Bank Statement Converter persistence (localStorage).
 *
 * Stored:     normalised transactions, statement summary, masked account number, history, settings, parser version.
 * NOT stored: PDF bytes, PDF passwords, account holder name, raw extracted line text.
 *
 * localStorage is specific to this browser/device and is NOT encrypted.
 */
import { MAX_HISTORY_ENTRIES, PARSER_VERSION, STORAGE_KEYS } from './constants.js';

function getStore() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function readJSON(key, fallback) {
  const store = getStore();
  if (!store) return fallback;
  let raw;
  try { raw = store.getItem(key); } catch { return fallback; }
  if (raw === null || raw === undefined) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    // Corrupted JSON: drop the key rather than crash the tool.
    try { store.removeItem(key); } catch { /* ignore */ }
    return fallback;
  }
}

function isQuotaError(e) {
  return e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
}

function writeJSON(key, value) {
  const store = getStore();
  if (!store) return { ok: false, error: 'storage-unavailable' };
  try {
    store.setItem(key, JSON.stringify(value));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: isQuotaError(e) ? 'quota' : 'write-failed' };
  }
}

// ---------------- history ----------------

export function getHistory() {
  const list = readJSON(STORAGE_KEYS.HISTORY, []);
  return Array.isArray(list) ? list.filter((h) => h && h.id) : [];
}

function setHistory(list) {
  return writeJSON(STORAGE_KEYS.HISTORY, list.slice(0, MAX_HISTORY_ENTRIES));
}

// ---------------- drafts ----------------

function getDrafts() {
  const d = readJSON(STORAGE_KEYS.DRAFTS, {});
  return d && typeof d === 'object' && !Array.isArray(d) ? d : {};
}

function stripForStorage(statement, transactions, report) {
  const { accountHolder, ...safeStatement } = statement; // holder name is not persisted
  return {
    statement: safeStatement,
    transactions: transactions.map(({ rawText, ...t }) => t),
    report: {
      warnings: report?.warnings || [],
      columns: report?.columns || [],
      lineReport: report?.lineReport
        ? { total: report.lineReport.total, counts: report.lineReport.counts, unparsed: report.lineReport.unparsed.slice(0, 200), skipped: [] }
        : null
    }
  };
}

/**
 * Save (create or update) a conversion: draft data + history entry.
 * On quota errors the oldest drafts are evicted; if it still fails, the
 * history entry is kept with draftSaved:false.
 * @returns {{ ok:boolean, draftSaved:boolean, evicted:number, error?:string }}
 */
export function saveConversion({ statement, transactions, report, verificationStatus }) {
  const draftId = statement.id;
  const drafts = getDrafts();
  drafts[draftId] = { ...stripForStorage(statement, transactions, report), savedAt: new Date().toISOString() };

  let history = getHistory().filter((h) => h.id !== draftId);
  const entry = {
    id: draftId,
    draftId,
    bankId: statement.bankId,
    bankName: statement.bankName,
    fileName: statement.fileName,
    fileSize: statement.fileSize,
    maskedAccount: statement.maskedAccount,
    periodFrom: statement.periodFrom,
    periodTo: statement.periodTo,
    transactionCount: transactions.length,
    verificationStatus,
    processedAt: statement.processedAt,
    updatedAt: new Date().toISOString(),
    parserVersion: statement.parserVersion || PARSER_VERSION,
    draftSaved: true
  };
  history.unshift(entry);
  history = history.slice(0, MAX_HISTORY_ENTRIES);

  // Drafts for entries that fell off the history are cleaned up.
  const keep = new Set(history.map((h) => h.draftId));
  for (const id of Object.keys(drafts)) if (!keep.has(id)) delete drafts[id];

  let evicted = 0;
  let res = writeJSON(STORAGE_KEYS.DRAFTS, drafts);
  while (!res.ok && res.error === 'quota') {
    const victims = history.filter((h) => h.draftId !== draftId && drafts[h.draftId]);
    const oldest = victims[victims.length - 1];
    if (!oldest) break;
    delete drafts[oldest.draftId];
    oldest.draftSaved = false;
    evicted++;
    res = writeJSON(STORAGE_KEYS.DRAFTS, drafts);
  }
  if (!res.ok) {
    delete drafts[draftId];
    entry.draftSaved = false;
    writeJSON(STORAGE_KEYS.DRAFTS, drafts);
  }
  const hres = setHistory(history);
  writeJSON(STORAGE_KEYS.PARSER_VERSION, PARSER_VERSION);
  return { ok: res.ok && hres.ok, draftSaved: entry.draftSaved, evicted, error: res.ok ? hres.error : res.error };
}

export function loadDraft(draftId) {
  const d = getDrafts()[draftId];
  if (!d || !d.statement || !Array.isArray(d.transactions)) return null;
  return {
    statement: { accountHolder: '', ...d.statement },
    transactions: d.transactions.map((t) => ({ warnings: [], errors: [], rawText: '', ...t })),
    report: d.report || { warnings: [], columns: [], lineReport: null },
    olderParser: (d.statement.parserVersion || '') !== PARSER_VERSION
  };
}

export function deleteConversion(id) {
  const history = getHistory().filter((h) => h.id !== id);
  const drafts = getDrafts();
  delete drafts[id];
  writeJSON(STORAGE_KEYS.DRAFTS, drafts);
  setHistory(history);
  return history;
}

export function clearAllConversions() {
  const store = getStore();
  try {
    store?.removeItem(STORAGE_KEYS.HISTORY);
    store?.removeItem(STORAGE_KEYS.DRAFTS);
  } catch { /* ignore */ }
  return [];
}

// ---------------- settings ----------------

const DEFAULT_SETTINGS = { pageSize: 50, lastBankChoice: 'auto' };

export function getSettings() {
  const s = readJSON(STORAGE_KEYS.SETTINGS, {});
  return { ...DEFAULT_SETTINGS, ...(s && typeof s === 'object' ? s : {}) };
}

export function saveSettings(partial) {
  const next = { ...getSettings(), ...partial };
  writeJSON(STORAGE_KEYS.SETTINGS, next);
  return next;
}

export function getStoredParserVersion() {
  return readJSON(STORAGE_KEYS.PARSER_VERSION, null);
}
