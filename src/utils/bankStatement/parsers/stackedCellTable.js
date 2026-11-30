/**
 * Stacked-cell table reader.
 *
 * Some statements (SBI's online account statement) print every cell wrapped inside its own
 * narrow column, so one transaction spans many lines:
 *
 *   Txn Date   Value Date  Description  Ref No./Cheque No.  Branch Code   Debit       Credit   Balance
 *   6 Jul      6 Jul       BY           TRANSFER            21495                     11,00,000.  11,00,000.00
 *   2026       2026        TRANSFER-    FROM                                          00
 *                          VENDOR       XXXXXXX0007 …
 *
 * Text columns are left-aligned to their header label, and Debit/Credit/Balance are
 * right-aligned to the right edge of their header label. Neighbouring cells can sit closer
 * than a word gap (PDF.js may even return "99922 1,00,000.0" as one item), so cells are
 * rebuilt from the original PDF items (`word.parts`) instead of merged words.
 *
 * A row starts at a line with a date fragment in the Txn Date column and runs until the next
 * one, across page breaks. Each cell's pieces are joined top to bottom: dates with a space,
 * amounts with nothing ("11,00,000." + "00"), text by word/character-wrap rules.
 * Nothing is guessed: a row whose amounts do not parse fails validation and is shown to the user.
 */
import { LINE_KIND } from '../constants.js';
import { cleanText } from '../parseUtils.js';

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
const RE_DAY_MONTH = /^\d{1,2}[\s\-/.]?([A-Za-z]{3,9}|\d{1,2})([\s\-/.]?\d{2,4})?$/;
const RE_NUMERIC_TOKEN = /^[-(]?[\d,]*\.?\d*\)?(cr|dr)?\.?$/i;

/**
 * @param {object} layout
 * @param {Record<string,string[]>} layout.labels   header word(s) per column key; first word of the label
 * @param {string[]} layout.required                column keys that must be present
 * @param {string[]} layout.subLabels                words of the 2nd/3rd header lines ("Date", "No./Cheque", …)
 */
function findHeader(line, layout) {
  const parts = line.words.flatMap((w) => w.parts || [{ str: w.text, x: w.x, xEnd: w.xEnd }]);
  const found = {};
  for (const p of parts) {
    for (const tok of splitTokens(p)) {
      const k = Object.keys(layout.labels).find((key) => !found[key] && layout.labels[key].includes(norm(tok.str)));
      if (k) found[k] = { x: tok.x, xEnd: tok.xEnd, label: tok.str };
    }
  }
  if (!layout.required.every((k) => found[k])) return null;
  return found;
}

/** Split an item with spaces into tokens, spreading its width by character count (monospace estimate). */
function splitTokens(p) {
  const str = p.str.trim();
  if (!str.includes(' ')) return [{ str, x: p.x, xEnd: p.xEnd }];
  const width = p.xEnd - p.x;
  const total = p.str.length || 1;
  const out = [];
  let idx = 0;
  for (const t of p.str.split(' ')) {
    if (t) out.push({ str: t, x: p.x + (width * idx) / total, xEnd: p.x + (width * (idx + t.length)) / total });
    idx += t.length + 1;
  }
  return out;
}

function buildColumns(header, layout) {
  const textKeys = layout.textColumns.filter((k) => header[k]).sort((a, b) => header[a].x - header[b].x);
  const text = textKeys.map((k, i) => ({
    key: k,
    start: header[k].x - 2,
    end: i + 1 < textKeys.length ? header[textKeys[i + 1]].x - 2 : Infinity
  }));
  const numeric = layout.numericColumns.filter((k) => header[k]).map((k) => ({ key: k, right: header[k].xEnd }));
  const rights = numeric.map((c) => c.right).sort((a, b) => a - b);
  const minGap = Math.min(...rights.slice(1).map((r, i) => r - rights[i]));
  return { text, numeric, numericReach: Number.isFinite(minGap) ? minGap / 2 : 20 };
}

/**
 * Cut an item into cell pieces. PDF.js may return neighbouring cells as one item
 * ("99922 1,00,000.0" = Branch Code + Debit, "11,00,000. 11,25,000.00" = Credit + Balance,
 * "2026 TRANSFER-" = Value Date + Description). An item that stays inside one text column is
 * kept whole; otherwise it is split into tokens: the first token is anchored at the item's
 * left edge, the last at its right edge, and each token goes to its column. A number goes to
 * the Debit/Credit/Balance column whose right edge is nearest to the number's right edge, if
 * it is within half the distance between those columns.
 */
function piecesOf(p, cols) {
  const str = p.str.trim();
  if (!str) return [];
  const col = textColumnAt(p.x, cols);
  const keyOf = (t) => {
    if (RE_NUMERIC_TOKEN.test(t.str) && /\d/.test(t.str)) {
      const near = cols.numeric
        .map((c) => ({ c, d: Math.abs(t.xEnd - c.right) }))
        .sort((a, b) => a.d - b.d)[0];
      if (near && near.d <= cols.numericReach) return near.c.key;
    }
    return textColumnAt(t.x, cols)?.key || null;
  };
  const tokens = splitTokens(p);
  if (col && p.xEnd <= col.end + 2 && tokens.every((t) => keyOf(t) === col.key)) {
    return [{ key: col.key, str, x: p.x, xEnd: p.xEnd }];
  }
  const pieces = [];
  for (const t of tokens) {
    const key = keyOf(t);
    const last = pieces[pieces.length - 1];
    if (last && last.key === key) { last.str += ' ' + t.str; last.xEnd = t.xEnd; } else pieces.push({ key, ...t });
  }
  return pieces;
}

function textColumnAt(x, cols) {
  let hit = null;
  for (const c of cols.text) if (x >= c.start) hit = c;
  return hit;
}

/** Join wrapped text pieces: no space after a hyphen/slash that ends a word ("TRANSFER-", "IMPS/") or when the line was filled to the edge mid-word. */
function joinText(pieces, limit) {
  let out = '';
  for (const p of pieces) {
    if (!out) { out = p.str; continue; }
    const prev = pieces[pieces.indexOf(p) - 1];
    const charW = (prev.xEnd - prev.x) / Math.max(1, prev.str.length);
    // A word too long for the column is cut by characters: that line is one token and leaves
    // less than one character of room. A line with spaces that happens to fill up is a word wrap.
    const filled = limit - prev.xEnd < charW && !/\s/.test(prev.str.trim());
    const glue = /\S[-/]$/.test(out) || (filled && /[A-Za-z0-9]$/.test(out) && /^[A-Za-z0-9]/.test(p.str)) ? '' : ' ';
    out += glue + p.str;
  }
  return cleanText(out);
}

/**
 * @returns ParseResult like parseTable(), or null when no stacked-cell header is found
 *          (so the caller can fall back to the generic engine).
 */
export function parseStackedCellTable(extracted, layout) {
  const pages = extracted?.pages || [];
  let header = null;
  for (const page of pages) {
    for (const line of page.lines) { header = findHeader(line, layout); if (header) break; }
    if (header) break;
  }
  if (!header) return null;

  const cols = buildColumns(header, layout);
  const lineLog = [];
  const rawRows = [];
  const warnings = [];
  const log = (page, line, kind, reason) => { lineLog.push({ page, text: line.text, kind, reason: reason || '' }); return lineLog.length - 1; };
  const subLabels = new Set(layout.subLabels.map(norm));
  const allPieces = [];

  // Pass 1: classify lines and collect cell pieces per row.
  const rows = [];
  let current = null;
  for (const page of pages) {
    let inTable = false;
    let headerTailLeft = 0;
    for (const line of page.lines) {
      if (findHeader(line, layout)) {
        inTable = true;
        headerTailLeft = 3;
        log(page.pageNumber, line, LINE_KIND.HEADER);
        continue;
      }
      if (!inTable) { log(page.pageNumber, line, LINE_KIND.SKIPPED, 'Page header (above table)'); continue; }
      const parts = line.words.flatMap((w) => w.parts || [{ str: w.text, x: w.x, xEnd: w.xEnd }]);
      if (headerTailLeft > 0 && parts.every((p) => p.str.split(/\s+/).filter(Boolean).every((t) => subLabels.has(norm(t))))) {
        headerTailLeft--;
        log(page.pageNumber, line, LINE_KIND.HEADER);
        continue;
      }
      headerTailLeft = 0;

      const pieces = parts.flatMap((p) => piecesOf(p, cols));
      const datePiece = pieces.find((p) => p.key === 'txnDate');
      const startsRow = datePiece && RE_DAY_MONTH.test(datePiece.str) && /[A-Za-z]|[-/.]/.test(datePiece.str);
      if (startsRow) {
        current = { page: page.pageNumber, pieces: [], lineRefs: [], texts: [] };
        rows.push(current);
      }
      const stray = pieces.filter((p) => !p.key);
      if (!current || stray.length) {
        log(page.pageNumber, line, LINE_KIND.UNPARSED, current ? 'Text outside the table columns' : 'Table line before the first transaction');
        continue;
      }
      current.pieces.push(...pieces);
      current.texts.push(line.text);
      current.lineRefs.push(log(page.pageNumber, line, startsRow ? LINE_KIND.ROW : LINE_KIND.CONTINUATION));
      allPieces.push(...pieces);
    }
  }

  // Right edge each text column actually reaches (to tell a mid-word wrap from a word wrap).
  const limit = {};
  for (const p of allPieces) limit[p.key] = Math.max(limit[p.key] || 0, p.xEnd);

  for (const r of rows) {
    const cell = (k) => r.pieces.filter((p) => p.key === k);
    const joinPlain = (k, glue) => cell(k).map((p) => p.str).join(glue).trim();
    const debitText = joinPlain('debit', '');
    const creditText = joinPlain('credit', '');
    const balanceText = joinPlain('balance', '');
    if (!debitText && !creditText && !balanceText) {
      for (const l of r.lineRefs) { lineLog[l].kind = LINE_KIND.UNPARSED; lineLog[l].reason = 'Date found but no amount or balance'; }
      continue;
    }
    const narration = joinText(cell('narration'), limit.narration);
    const reference = joinText(cell('reference'), limit.reference);
    rawRows.push({
      dateText: joinPlain('txnDate', ' '),
      valueDateText: joinPlain('valueDate', ' '),
      narration,
      narrationParts: [narration],
      // SBI prints a bare "/" (the "account / name" template with both parts empty) — no reference.
      reference: /[A-Za-z0-9]/.test(reference) ? reference : '',
      debitText,
      creditText,
      amountText: '',
      drcrText: '',
      balanceText,
      sourcePage: r.page,
      rawText: r.texts.join(' ⏎ '),
      warnings: []
    });
  }

  const errors = rawRows.length ? [] : [{ code: 'NO_TRANSACTIONS', message: 'A transaction table header was found but no transaction rows could be read.' }];
  const counts = {};
  for (const e of lineLog) counts[e.kind] = (counts[e.kind] || 0) + 1;
  const unparsed = lineLog.filter((e) => e.kind === LINE_KIND.UNPARSED);
  if (unparsed.length) warnings.push(`${unparsed.length} line(s) inside the transaction table could not be parsed. Review them below.`);

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    columns: Object.values(header).sort((a, b) => a.x - b.x).map((h) => h.label),
    rawRows,
    tableMeta: { openingBalance: null, closingBalance: null, totals: null, summary: null },
    lineReport: { total: lineLog.length, counts, unparsed, skipped: lineLog.filter((e) => e.kind === LINE_KIND.SKIPPED) }
  };
}
