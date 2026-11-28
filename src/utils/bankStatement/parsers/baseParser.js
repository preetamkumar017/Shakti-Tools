/**
 * Column-layout table engine shared by all bank parsers.
 *
 * Bank modules call createTableParser(config) with identification data and
 * optional extra header aliases. The engine itself never changes per bank.
 *
 * Input:  extracted = { pages:[{ pageNumber, lines:[{ y, h, words:[{text,x,xEnd}], text }] }], fullText }
 * Output: ParseResult (see parse() below). Every input line is classified exactly once.
 */
import { COLUMN_ALIASES, NUMERIC_COLUMNS } from './columnAliases.js';
import { LINE_KIND } from '../constants.js';
import { looksLikeDateStart, parseIndianAmount, parseIndianDate, parseSignedBalance, normKey, cleanText } from '../parseUtils.js';

const MAX_HEADER_WINDOW = 4;

const RE_OPENING = /(opening\s*balance|balance\s*b\s*\/\s*f|brought\s*forward|^\s*b\s*\/\s*f\b)/i;
const RE_CLOSING = /(closing\s*balance|carried\s*forward|balance\s*c\s*\/\s*f|^\s*c\s*\/\s*f\b)/i;
const RE_TOTAL = /^\s*(grand\s*)?totals?\b|^\s*transaction\s*totals?\b/i;
const RE_PAGE_MARKER = /^\s*(page\s*(no\.?)?\s*:?\s*\d+(\s*(of|\/)\s*\d+)?|\d+\s*(of|\/)\s*\d+)\s*$/i;

const isAmountLike = (t) => /^[-(]?\s*(₹|rs\.?|inr)?\s*[\d,]+(\.\d{1,2})?\s*\)?-?\s*(cr|dr)?\.?$/i.test(t.trim()) && /\d/.test(t);
const isDrCrToken = (t) => /^(cr|dr|c|d)\.?$/i.test(t.trim());

function mergeAliases(extra = {}) {
  const out = {};
  for (const [k, list] of Object.entries(COLUMN_ALIASES)) {
    out[k] = [...new Set([...(extra[k] || []).map(normKey), ...list])];
  }
  return out;
}

/**
 * Try to read a header row from a line. Returns columns sorted by x, or null.
 */
export function detectHeaderColumns(line, aliases) {
  const words = line.words;
  const candidates = [];
  for (let i = 0; i < words.length; i++) {
    let joined = '';
    for (let len = 1; len <= MAX_HEADER_WINDOW && i + len <= words.length; len++) {
      if (len > 1) {
        // only join words of the same label (small gap), never across separate columns
        const prev = words[i + len - 2];
        const next = words[i + len - 1];
        if (next.x - prev.xEnd > (next.h || line.h || 8) * 1.2) break;
      }
      joined += normKey(words[i + len - 1].text);
      if (!joined) continue;
      for (const [col, list] of Object.entries(aliases)) {
        for (const alias of list) {
          const exact = joined === alias;
          const prefix = !exact && len === 1 && alias.length >= 5 && joined.startsWith(alias) && joined.length - alias.length <= 6;
          if (exact || prefix) {
            candidates.push({ col, start: i, len, score: alias.length * 10 + (exact ? 5 : 0) - len, x: words[i].x, xEnd: words[i + len - 1].xEnd, label: words.slice(i, i + len).map((w) => w.text).join(' ') });
          }
        }
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const used = new Set();
  const found = {};
  for (const c of candidates) {
    if (found[c.col]) continue;
    let clash = false;
    for (let k = c.start; k < c.start + c.len; k++) if (used.has(k)) clash = true;
    if (clash) continue;
    for (let k = c.start; k < c.start + c.len; k++) used.add(k);
    found[c.col] = { key: c.col, x: c.x, xEnd: c.xEnd, label: c.label };
  }

  // "Date" alone with a separate value-date column is the transaction date; if only a value date exists use it.
  if (!found.txnDate && found.valueDate) {
    found.txnDate = found.valueDate;
    delete found.valueDate;
  }
  const hasAmounts = (found.debit && found.credit) || found.amount;
  const count = Object.keys(found).length;
  if (!found.txnDate || !found.balance || !hasAmounts || count < 4) return null;

  const cols = Object.values(found).sort((a, b) => a.x - b.x);
  for (const c of cols) {
    c.center = (c.x + c.xEnd) / 2;
    c.numeric = NUMERIC_COLUMNS.includes(c.key);
  }
  return cols;
}

function assignColumn(word, cols, tol) {
  const center = (word.x + word.xEnd) / 2;
  let base = cols[0];
  for (const c of cols) if (c.x - tol <= center) base = c;
  const text = word.text;
  const amountish = isAmountLike(text);
  const drcrish = isDrCrToken(text);
  if (amountish || drcrish) {
    const firstNumericX = Math.min(...cols.filter((c) => c.numeric || c.key === 'drcr').map((c) => c.x));
    if (base.numeric || base.key === 'drcr' || word.xEnd >= firstNumericX) {
      const pool = cols.filter((c) => (amountish && !drcrish ? c.numeric : c.numeric || c.key === 'drcr'));
      let best = null;
      for (const c of pool) {
        const d = Math.abs(center - c.center);
        if (!best || d < best.d) best = { c, d };
      }
      if (best) return best.c.key;
    }
  }
  return base.key;
}

function splitLineIntoColumns(line, cols) {
  const tol = (line.h || 8) * 0.6;
  const out = {};
  for (const w of line.words) {
    const key = assignColumn(w, cols, tol);
    out[key] = out[key] ? `${out[key]} ${w.text}` : w.text;
  }
  return out;
}

function isHeaderRepeat(line, aliases) {
  return !!detectHeaderColumns(line, aliases);
}

function rowHasNumbers(cells) {
  return NUMERIC_COLUMNS.some((k) => cells[k] && parseIndianAmount(cells[k]) !== null);
}

/**
 * Generic metadata extraction from statement text (line by line).
 * Returns only what is explicitly present; nothing is inferred.
 */
export function extractStatementMetadata(text) {
  const lines = String(text || '').split(/\n/);
  const meta = { accountNumberRaw: null, accountHolder: null, periodFrom: null, periodTo: null, openingBalance: null, closingBalance: null };
  const DATE = '(\\d{1,2}[\\s/\\-.][A-Za-z0-9]{2,9}[\\s/\\-.,]*\\d{2,4})';
  const rePeriod = new RegExp(`(?:statement\\s*(?:period|from)|period|from)\\s*[:\\-]?\\s*${DATE}\\s*(?:to|till|upto|–|-)\\s*${DATE}`, 'i');
  const reAmount = '((?:₹|rs\\.?|inr)?[ \\t]*[\\d,]+\\.\\d{1,2}(?:[ \\t]*(?:cr|dr)\\.?)?)';
  const reOpen = new RegExp(`opening[ \\t]*balance[ \\t]*(?:\\((?:inr|rs\\.?|₹)\\))?[ \\t]*[:\\-]?[ \\t]*${reAmount}`, 'i');
  const reClose = new RegExp(`closing[ \\t]*balance[ \\t]*(?:\\((?:inr|rs\\.?|₹)\\))?[ \\t]*[:\\-]?[ \\t]*${reAmount}`, 'i');
  const reAcct = /\b(?:a\/c|acct|account)[ \t]*(?:no|number|num)?\.?[ \t]*[:\-#]?[ \t]*([0-9Xx*][0-9Xx* -]{5,24}[0-9Xx*])/i;
  const reHolder = /\b(?:account[ \t]*holder(?:'?s)?(?:[ \t]*name)?|account[ \t]*name|customer[ \t]*name)[ \t]*[:\-]?[ \t]*([A-Za-z][A-Za-z .&'/-]{2,60})/i;
  const reNameLine = /^\s*name\s*[:\-]\s*([A-Za-z][A-Za-z .&'/-]{2,60})/i;

  for (const raw of lines) {
    const l = raw.trim();
    if (!l) continue;
    if (!meta.accountNumberRaw) {
      const m = l.match(reAcct);
      if (m && (m[1].replace(/[^0-9]/g, '').length >= 4)) meta.accountNumberRaw = m[1].replace(/[\s-]/g, '');
    }
    if (!meta.accountHolder) {
      const m = l.match(reHolder) || l.match(reNameLine);
      if (m) meta.accountHolder = cleanText(m[1]).replace(/\s+(account|a\/c|branch|ifsc|address).*$/i, '');
    }
    if (!meta.periodFrom) {
      const m = l.match(rePeriod);
      if (m) {
        const f = parseIndianDate(m[1]);
        const t = parseIndianDate(m[2]);
        if (f && t) { meta.periodFrom = f; meta.periodTo = t; }
      }
    }
    if (meta.openingBalance === null) {
      const m = l.match(reOpen);
      if (m) meta.openingBalance = parseSignedBalance(m[1]);
    }
    if (meta.closingBalance === null) {
      const m = l.match(reClose);
      if (m) meta.closingBalance = parseSignedBalance(m[1]);
    }
  }
  return meta;
}

/**
 * @param {object} config
 * @param {string} config.id
 * @param {string} config.bankName
 * @param {string} config.shortName
 * @param {boolean} [config.verified=false]   true only after real-statement testing
 * @param {string[]} config.nameKeywords      bank names as printed on statements
 * @param {string} [config.ifscPrefix]        4-letter IFSC bank code
 * @param {string[]} [config.otherKeywords]   e.g. official domains
 * @param {object} [config.extraAliases]      { columnKey: [header labels] }
 * @param {boolean} [config.manualOnly]       never auto-detected (generic parser)
 */
export function createTableParser(config) {
  const aliases = mergeAliases(config.extraAliases);
  const nameRes = (config.nameKeywords || []).map((k) => new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*'), 'i'));
  const ifscRe = config.ifscPrefix ? new RegExp(`\\b${config.ifscPrefix}0[A-Z0-9]{6}\\b`, 'i') : null;
  const otherRes = (config.otherKeywords || []).map((k) => new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));

  return {
    id: config.id,
    bankName: config.bankName,
    shortName: config.shortName,
    verified: !!config.verified,
    manualOnly: !!config.manualOnly,

    /** 0..1 confidence that this text is from this bank (identity only, not layout support). */
    detect(firstPageText) {
      if (config.manualOnly) return 0;
      const t = String(firstPageText || '');
      let score = 0;
      if (nameRes.some((r) => r.test(t))) score += 0.6;
      if (ifscRe && ifscRe.test(t)) score += 0.3;
      if (otherRes.some((r) => r.test(t))) score += 0.1;
      return Math.min(1, score);
    },

    getStatementMetadata(text) {
      return extractStatementMetadata(text);
    },

    parse(extracted) {
      return parseTable(extracted, aliases);
    }
  };
}

/**
 * Core table walk. Exported for unit tests.
 */
export function parseTable(extracted, aliases = mergeAliases()) {
  const pages = extracted?.pages || [];
  const lineLog = [];
  const rawRows = [];
  const errors = [];
  const warnings = [];
  let cols = null;
  let headerLabels = null;
  let current = null;
  const tableMeta = { openingBalance: null, closingBalance: null, totals: null };
  const log = (page, line, kind, reason) => lineLog.push({ page, text: line.text, kind, reason: reason || '' });

  const finalize = () => {
    if (!current) return;
    const c = current.cells;
    const hasAny = rowHasNumbers(c);
    const narr = c.narration || '';
    if (!hasAny) {
      // A date-like line with no amounts is not a transaction: report its lines as unparsed.
      for (const l of current.lineRefs) {
        const entry = lineLog[l];
        entry.kind = LINE_KIND.UNPARSED;
        entry.reason = 'Date found but no amount or balance';
      }
    } else if (RE_OPENING.test(narr) && !parseIndianAmount(c.debit) && !parseIndianAmount(c.credit) && !parseIndianAmount(c.amount)) {
      tableMeta.openingBalance = parseSignedBalance(c.balance);
      for (const l of current.lineRefs) { lineLog[l].kind = LINE_KIND.METADATA; lineLog[l].reason = 'Opening balance row'; }
    } else if (RE_CLOSING.test(narr) && !parseIndianAmount(c.debit) && !parseIndianAmount(c.credit) && !parseIndianAmount(c.amount)) {
      tableMeta.closingBalance = parseSignedBalance(c.balance);
      for (const l of current.lineRefs) { lineLog[l].kind = LINE_KIND.METADATA; lineLog[l].reason = 'Closing balance row'; }
    } else {
      rawRows.push({
        dateText: c.txnDate || '',
        valueDateText: c.valueDate || '',
        narration: cleanText(c.narration),
        reference: cleanText(c.reference),
        debitText: c.debit || '',
        creditText: c.credit || '',
        amountText: c.amount || '',
        drcrText: c.drcr || '',
        balanceText: c.balance || '',
        sourcePage: current.page,
        rawText: current.texts.join(' ⏎ '),
        warnings: current.warnings
      });
    }
    current = null;
  };

  const addCells = (target, cells) => {
    for (const [k, v] of Object.entries(cells)) {
      target[k] = target[k] ? `${target[k]} ${v}` : v;
    }
  };

  for (const page of pages) {
    let pageInTable = false;
    let lastRowY = null;
    for (const line of page.lines) {
      // 1. Header (first or repeated)
      const headerCols = detectHeaderColumns(line, aliases);
      if (headerCols) {
        if (!cols) {
          cols = headerCols;
          headerLabels = headerCols.map((c) => `${c.key}:${c.label}`);
        } else {
          // Repeated header — keep geometry from this page (layouts can shift slightly per page)
          cols = headerCols;
        }
        log(page.pageNumber, line, LINE_KIND.HEADER);
        pageInTable = true;
        lastRowY = line.y;
        continue;
      }
      if (RE_PAGE_MARKER.test(line.text)) {
        log(page.pageNumber, line, LINE_KIND.SKIPPED, 'Page number');
        continue;
      }
      if (!cols) {
        log(page.pageNumber, line, LINE_KIND.SKIPPED, 'Before transaction table');
        continue;
      }

      const cells = splitLineIntoColumns(line, cols);
      const dateText = cells.txnDate || '';
      const lineText = line.text;

      // 2. New transaction row
      if (looksLikeDateStart(dateText)) {
        finalize();
        lineLog.push({ page: page.pageNumber, text: lineText, kind: LINE_KIND.ROW, reason: '' });
        current = { page: page.pageNumber, cells: { ...cells }, texts: [lineText], lineRefs: [lineLog.length - 1], warnings: [], lastY: line.y, h: line.h };
        pageInTable = true;
        lastRowY = line.y;
        continue;
      }

      // 3. Balance / total lines without a date
      if (RE_OPENING.test(lineText) || RE_CLOSING.test(lineText) || RE_TOTAL.test(lineText)) {
        finalize();
        const bal = parseSignedBalance(cells.balance);
        if (RE_OPENING.test(lineText) && bal !== null) tableMeta.openingBalance = bal;
        else if (RE_CLOSING.test(lineText) && bal !== null) tableMeta.closingBalance = bal;
        else if (RE_TOTAL.test(lineText)) {
          const d = parseIndianAmount(cells.debit);
          const c = parseIndianAmount(cells.credit);
          if (d || c) tableMeta.totals = { debit: d ? d.value : null, credit: c ? c.value : null };
        }
        log(page.pageNumber, line, LINE_KIND.METADATA, 'Balance / total line');
        continue;
      }

      // 4. Continuation of the current row
      const dateFragmentOnly = !dateText || /^[A-Za-z]{3,9}[\s,/-]*\d{0,4}$|^\d{2,4}$/.test(dateText.trim());
      const gapOk = current && (current.page === page.pageNumber
        ? (current.lastY - line.y) <= Math.max(line.h, current.h) * 3.2
        : pageInTable && lastRowY !== null && (lastRowY - line.y) <= line.h * 3.2);
      const numericClash = current && NUMERIC_COLUMNS.some((k) => cells[k] && current.cells[k] && parseIndianAmount(cells[k]) && parseIndianAmount(current.cells[k]));
      if (current && dateFragmentOnly && gapOk && !numericClash) {
        if (current.page !== page.pageNumber && !current.warnings.includes('Row continues on next page')) {
          current.warnings.push('Row continues on next page');
        }
        addCells(current.cells, cells);
        current.texts.push(lineText);
        lineLog.push({ page: page.pageNumber, text: lineText, kind: LINE_KIND.CONTINUATION, reason: '' });
        current.lineRefs.push(lineLog.length - 1);
        current.lastY = line.y;
        lastRowY = line.y;
        continue;
      }

      // 5. Anything else outside the table body on this page is page furniture; inside it is unparsed.
      finalize();
      if (!pageInTable) {
        log(page.pageNumber, line, LINE_KIND.SKIPPED, 'Outside transaction table');
      } else {
        log(page.pageNumber, line, LINE_KIND.UNPARSED, numericClash ? 'Amounts did not fit the previous row' : 'Did not match the table layout');
      }
    }
    // Rows do not carry over pages unless the next page continues them (handled above).
  }
  finalize();

  if (!cols) {
    errors.push({ code: 'UNSUPPORTED_LAYOUT', message: 'No transaction table header was recognised (needs Date, Balance and Debit/Credit or Amount columns). This statement layout is not supported yet.' });
  } else if (rawRows.length === 0) {
    errors.push({ code: 'NO_TRANSACTIONS', message: 'A transaction table header was found but no transaction rows could be read.' });
  }

  const counts = {};
  for (const e of lineLog) counts[e.kind] = (counts[e.kind] || 0) + 1;
  const unparsed = lineLog.filter((e) => e.kind === LINE_KIND.UNPARSED);
  if (unparsed.length) warnings.push(`${unparsed.length} line(s) inside the transaction table could not be parsed. Review them below.`);

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    columns: headerLabels || [],
    rawRows,
    tableMeta,
    lineReport: {
      total: lineLog.length,
      counts,
      unparsed,
      skipped: lineLog.filter((e) => e.kind === LINE_KIND.SKIPPED)
    }
  };
}

export { mergeAliases };
