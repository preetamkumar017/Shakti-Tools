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
const RE_SUMMARY_TITLE = /^\s*(statement\s*summary|account\s*summary|summary)\b/i;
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

const DATE_KEYS = ['txnDate', 'valueDate'];
const TEXT_KEYS = ['narration', 'reference'];

/** A word that may legitimately sit in a date column (full date, or a wrapped piece of one). */
export function isDateLikeWord(text) {
  const t = text.trim();
  return looksLikeDateStart(t) || /^\d{2,4}$/.test(t) || /^[A-Za-z]{3,9}[\s,/-]*\d{0,4}$/.test(t) || /^\d{1,2}:\d{2}(:\d{2})?$/.test(t);
}

function nearestTextColumn(word, cols) {
  const center = (word.x + word.xEnd) / 2;
  let best = null;
  for (const c of cols) {
    if (!TEXT_KEYS.includes(c.key)) continue;
    const d = center < c.x ? c.x - center : center > c.xEnd ? center - c.xEnd : 0;
    if (!best || d < best.d) best = { key: c.key, d };
  }
  return best?.key || null;
}

// eslint-disable-next-line no-useless-escape -- kept as-is: covered by real-statement regression tests
const RE_LEADING_DATE = /^(\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4}|\d{1,2}[\s\-]?[A-Za-z]{3,9}[\s\-]?\d{2,4}|\d{4}-\d{2}-\d{2})\s+(\S.*)$/;

/**
 * Tightly-spaced PDFs can merge "01/03/26" and the narration into one word.
 * When such a word lands in a date column, split it (x positions estimated by
 * character share) so the narration part can go to its own column.
 */
function splitMergedDateWords(words, cols, tol) {
  const out = [];
  for (const w of words) {
    const m = w.text.match(RE_LEADING_DATE);
    // judge by where the word STARTS: a long merged word's centre lies in the narration column
    const startProbe = { text: m ? m[1] : w.text, x: w.x, xEnd: w.x + 1 };
    if (m && DATE_KEYS.includes(assignColumn(startProbe, cols, tol)) && parseIndianDate(m[1])) {
      const perChar = (w.xEnd - w.x) / Math.max(1, w.text.length);
      const cut = w.x + perChar * m[1].length;
      out.push({ ...w, text: m[1], xEnd: cut });
      out.push({ ...w, text: m[2], x: cut + perChar * (w.text.length - m[1].length - m[2].length) });
    } else {
      out.push(w);
    }
  }
  return out;
}

/**
 * Assign every word of a line to a column. Returns { cells, narrationX } where
 * narrationX is the left edge of the first narration word (used to learn where
 * narration text really starts — headers are often centred over the column).
 */
function splitLineIntoColumns(line, cols) {
  const tol = (line.h || 8) * 0.6;
  const out = {};
  let narrationX = null;
  let firstKey = null;
  for (const w of splitMergedDateWords(line.words, cols, tol)) {
    let key = assignColumn(w, cols, tol);
    // Date columns only hold dates. Text that lands there (e.g. narration that starts
    // left of a centred "Narration" header) belongs to the nearest text column.
    if (DATE_KEYS.includes(key)) {
      // Full dates always stay. A bare fragment ("2026", "Nov") only counts when it sits
      // under the date header — otherwise it is e.g. the tail of a wrapped reference ("99").
      const col = cols.find((c) => c.key === key);
      const full = looksLikeDateStart(w.text);
      const fragmentOk = !full && isDateLikeWord(w.text) && w.x <= col.xEnd + tol;
      if (!full && !fragmentOk) key = nearestTextColumn(w, cols) || key;
    }
    if (key === 'narration' && narrationX === null) narrationX = w.x;
    if (firstKey === null) firstKey = key;
    out[key] = out[key] ? `${out[key]} ${w.text}` : w.text;
  }
  return { cells: out, narrationX, firstKey };
}

// ---- "label row + value row" summary blocks (e.g. Opening Balance | Debits | Credits | Closing Bal) ----
const SUMMARY_LABELS = [
  [/^openingbal(ance)?$/, 'openingBalance'],
  [/^closingbal(ance)?$/, 'closingBalance'],
  [/^(total)?(debits?|withdrawals?)(amount)?$/, 'totalDebit'],
  [/^(total)?(credits?|deposits?)(amount)?$/, 'totalCredit'],
  [/^(dr|debit|withdrawal)count$/, 'drCount'],
  [/^(cr|credit|deposit)count$/, 'crCount']
];

export function parseSummaryBlock(labelLine, valueLine) {
  if (!labelLine || !valueLine) return null;
  const labels = [];
  for (const w of labelLine.words) {
    const k = normKey(w.text);
    const hit = SUMMARY_LABELS.find(([re]) => re.test(k));
    if (hit) labels.push({ field: hit[1], center: (w.x + w.xEnd) / 2 });
    else return null; // every word in the label row must be a known label
  }
  if (labels.length < 2 || !labels.some((l) => l.field === 'openingBalance' || l.field === 'closingBalance')) return null;
  if (!valueLine.words.length || !valueLine.words.every((w) => isAmountLike(w.text) || /^\d+$/.test(w.text.trim()))) return null;
  const values = valueLine.words.map((w) => ({ text: w.text, center: (w.x + w.xEnd) / 2, used: false }));
  const out = {};
  for (const l of labels) {
    let best = null;
    for (const v of values) {
      if (v.used) continue;
      const d = Math.abs(v.center - l.center);
      if (!best || d < best.d) best = { v, d };
    }
    if (!best) return null;
    best.v.used = true;
    if (l.field === 'drCount' || l.field === 'crCount') {
      if (!/^\d+$/.test(best.v.text.trim())) return null;
      out[l.field] = parseInt(best.v.text, 10);
    } else {
      const val = l.field === 'openingBalance' || l.field === 'closingBalance' ? parseSignedBalance(best.v.text) : parseIndianAmount(best.v.text)?.value ?? null;
      if (val === null) return null;
      out[l.field] = val;
    }
  }
  return out;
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
  const rePeriod = new RegExp(`(?:statement\\s*(?:period|from)|period|from)\\s*[:\\-]?\\s*${DATE}\\s*(?:to|till|upto|–|-)[\\s:]*${DATE}`, 'i');
  const reAmount = '(-?[ \\t]*(?:₹|rs\\.?|inr)?[ \\t]*-?[\\d,]+\\.\\d{1,2}(?:[ \\t]*(?:cr|dr)\\.?)?)';
  const reOpen = new RegExp(`opening[ \\t]*balance[ \\t]*(?:\\((?:inr|rs\\.?|₹)\\))?[ \\t]*[:\\-]?[ \\t]*${reAmount}`, 'i');
  const reClose = new RegExp(`closing[ \\t]*balance[ \\t]*(?:\\((?:inr|rs\\.?|₹)\\))?[ \\t]*[:\\-]?[ \\t]*${reAmount}`, 'i');
  const reAcct = /\b(?:a\/c|acct|account)[ \t]*(?:no|number|num)?\.?[ \t]*[:\-#]?[ \t]*([0-9Xx*][0-9Xx* -]{5,24}[0-9Xx*])/i;
  // eslint-disable-next-line no-useless-escape -- kept as-is: covered by real-statement regression tests
  const reHolder = /\b(?:account[ \t]*holder(?:'?s)?(?:[ \t]*name)?|account[ \t]*name|customer[ \t]*name)[ \t]*[:\-]?[ \t]*([A-Za-z][A-Za-z .&'/-]{2,60})/i;
  // eslint-disable-next-line no-useless-escape -- kept as-is: covered by real-statement regression tests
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
 * @param {string}  [config.testedOn]         which real statement layout(s) it was verified on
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
  // IFSC printed next to an "IFSC" / "IFS Code" label identifies the account's own branch; a bare
  // IFSC can just as well be a counter-party inside a narration.
  const ifscLabelRe = config.ifscPrefix ? new RegExp(`\\bIFSC?[^A-Za-z0-9\\n]{0,4}(?:code)?[^A-Za-z0-9\\n]{0,6}${config.ifscPrefix}0[A-Z0-9]{6}\\b`, 'i') : null;
  const otherRes = (config.otherKeywords || []).map((k) => new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));

  return {
    id: config.id,
    bankName: config.bankName,
    shortName: config.shortName,
    verified: !!config.verified,
    testedOn: config.testedOn || '',
    manualOnly: !!config.manualOnly,

    /** 0..1 confidence that this text is from this bank (identity only, not layout support). */
    detect(firstPageText) {
      if (config.manualOnly) return 0;
      const t = String(firstPageText || '');
      let score = 0;
      if (nameRes.some((r) => r.test(t))) score += 0.6;
      if (ifscLabelRe && ifscLabelRe.test(t)) score += 0.5;
      else if (ifscRe && ifscRe.test(t)) score += 0.15;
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
 * Some banks hard-wrap narration every N characters, cutting words in half
 * ("KARNATAKA PAPER INDU" + "STRY"). If most wrapped pieces have exactly the same
 * length, the wrap is fixed-width and pieces are re-joined without a space.
 * Otherwise pieces are joined with a space (word wrap).
 */
export function rejoinFixedWidthNarrations(rawRows) {
  const lens = [];
  for (const r of rawRows) {
    const parts = r.narrationParts || [];
    for (let i = 0; i < parts.length - 1; i++) lens.push(parts[i].length);
  }
  let width = null;
  if (lens.length >= 5) {
    const freq = new Map();
    for (const l of lens) freq.set(l, (freq.get(l) || 0) + 1);
    const [mode, n] = [...freq.entries()].sort((a, b) => b[1] - a[1])[0];
    if (n / lens.length >= 0.6 && mode >= 15) width = mode;
  }
  for (const r of rawRows) {
    const parts = r.narrationParts || [];
    if (parts.length > 1 && width) {
      let out = parts[0];
      for (let i = 1; i < parts.length; i++) out += (parts[i - 1].length >= width ? '' : ' ') + parts[i];
      r.narration = cleanText(out);
    }
    delete r.narrationParts;
  }
  return width;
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
  const tableMeta = { openingBalance: null, closingBalance: null, totals: null, summary: null };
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
        narrationParts: current.narrParts.map(cleanText),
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

  // Text that repeats on many pages (bank name, disclaimers) is page furniture, not data.
  const pageFreq = new Map();
  for (const page of pages) {
    for (const t of new Set(page.lines.map((l) => l.text))) pageFreq.set(t, (pageFreq.get(t) || 0) + 1);
  }
  const repeatThreshold = Math.max(2, Math.ceil(pages.length * 0.5));
  const isRepeatedFurniture = (text) => pages.length >= 2 && (pageFreq.get(text) || 0) >= repeatThreshold;

  // Learned left edge of narration text (mode of row values) — headers are often centred.
  const narrXCounts = new Map();
  const narrStart = () => {
    let best = null;
    for (const [x, n] of narrXCounts) if (!best || n > best.n) best = { x, n };
    return best ? best.x : null;
  };

  for (const page of pages) {
    let pageInTable = false;
    let lastRowY = null;
    for (let li = 0; li < page.lines.length; li++) {
      const line = page.lines[li];
      // 1. Header (first or repeated). A row may continue below a repeated header, so do not finalize.
      const headerCols = detectHeaderColumns(line, aliases);
      if (headerCols) {
        if (!cols) headerLabels = headerCols.map((c) => `${c.key}:${c.label}`);
        cols = headerCols; // repeated headers refresh geometry (layouts can shift slightly per page)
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

      // 2. Summary block: a row of labels followed by a row of values
      const summary = parseSummaryBlock(line, page.lines[li + 1]);
      if (summary) {
        finalize();
        tableMeta.summary = { ...(tableMeta.summary || {}), ...summary };
        log(page.pageNumber, line, LINE_KIND.METADATA, 'Statement summary labels');
        log(page.pageNumber, page.lines[li + 1], LINE_KIND.METADATA, 'Statement summary values');
        li++;
        continue;
      }

      const { cells, narrationX, firstKey } = splitLineIntoColumns(line, cols);
      const dateText = cells.txnDate || '';
      const lineText = line.text;

      // 3. New transaction row
      if (looksLikeDateStart(dateText)) {
        finalize();
        lineLog.push({ page: page.pageNumber, text: lineText, kind: LINE_KIND.ROW, reason: '' });
        current = { page: page.pageNumber, lastPage: page.pageNumber, cells: { ...cells }, narrParts: cells.narration ? [cells.narration] : [], texts: [lineText], lineRefs: [lineLog.length - 1], warnings: [], lastY: line.y, h: line.h };
        if (narrationX !== null) {
          const k = Math.round(narrationX);
          narrXCounts.set(k, (narrXCounts.get(k) || 0) + 1);
        }
        pageInTable = true;
        lastRowY = line.y;
        continue;
      }

      // 4. Balance / total / summary-title lines without a date
      if (RE_SUMMARY_TITLE.test(lineText)) {
        finalize();
        log(page.pageNumber, line, LINE_KIND.METADATA, 'Summary heading');
        continue;
      }
      const lineHasAmount = /\d[\d,]*\.\d{2}\b/.test(lineText);
      if (lineHasAmount && (RE_OPENING.test(lineText) || RE_CLOSING.test(lineText) || RE_TOTAL.test(lineText))) {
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

      // 5. Continuation of the current row (wrapped narration / reference / date)
      if (current) {
        const dateFragmentOnly = !dateText || isDateLikeWord(dateText);
        const numericClash = NUMERIC_COLUMNS.some((k) => cells[k] && current.cells[k] && parseIndianAmount(cells[k]) && parseIndianAmount(current.cells[k]));
        const ns = narrStart();
        const firstX = line.words[0].x;
        const tolA = 1.5 * (line.h || 8);
        // Continuation text starts under the narration column, or under another text column
        // (reference, transaction type) at that column's own left edge.
        const firstCol = cols.find((c) => c.key === firstKey);
        const aligned = ns === null || firstX >= ns - tolA
          || (['reference', 'drcr'].includes(firstKey) && firstCol && Math.abs(firstX - firstCol.x) <= tolA && !rowHasNumbers(cells));
        const strictlyAligned = ns !== null && Math.abs(firstX - ns) <= tolA && !rowHasNumbers(cells);
        let gapOk;
        if (current.lastPage === page.pageNumber) gapOk = (current.lastY - line.y) <= Math.max(line.h, current.h) * 3.2;
        else if (pageInTable) gapOk = lastRowY !== null && (lastRowY - line.y) <= line.h * 3.2;
        else gapOk = strictlyAligned; // new page, no repeated header: only text aligned with narration
        if (dateFragmentOnly && !numericClash && aligned && gapOk) {
          if (current.lastPage !== page.pageNumber && !current.warnings.includes('Row continues on next page')) {
            current.warnings.push('Row continues on next page');
          }
          addCells(current.cells, cells);
          if (cells.narration) current.narrParts.push(cells.narration);
          current.texts.push(lineText);
          lineLog.push({ page: page.pageNumber, text: lineText, kind: LINE_KIND.CONTINUATION, reason: '' });
          current.lineRefs.push(lineLog.length - 1);
          current.lastY = line.y;
          current.lastPage = page.pageNumber;
          lastRowY = line.y;
          continue;
        }
        if (numericClash) {
          finalize();
          log(page.pageNumber, line, LINE_KIND.UNPARSED, 'Amounts did not fit the previous row');
          continue;
        }
      }

      // 6. Everything else. Above the table on a page it is page header; inside the table it is
      //    unparsed (shown to the user) unless it repeats on most pages (header/footer furniture).
      if (!pageInTable) {
        log(page.pageNumber, line, LINE_KIND.SKIPPED, 'Page header (above table)');
        continue; // keep `current` open: its narration may continue below the page header
      }
      if (isRepeatedFurniture(lineText)) {
        // footer furniture does not end the current row: its narration may continue on the next page
        log(page.pageNumber, line, LINE_KIND.SKIPPED, 'Repeated on most pages (header/footer)');
        continue;
      }
      finalize();
      log(page.pageNumber, line, LINE_KIND.UNPARSED, 'Did not match the table layout');
    }
  }
  finalize();
  rejoinFixedWidthNarrations(rawRows);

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
