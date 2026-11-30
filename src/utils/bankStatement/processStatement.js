/**
 * Pipeline orchestrator:
 *   extracted pages → bank detection → bank parser → normalisation → statement object
 * Validation is run separately (and re-run on every edit) by balanceValidator.
 */
import { detectBank } from './bankDetector.js';
import { getParser } from './parserRegistry.js';
import { normalizeRawRows } from './transactionNormalizer.js';
import { maskAccountNumber, toPaise } from './parseUtils.js';
import { PARSER_VERSION } from './constants.js';

export class StatementProcessingError extends Error {
  constructor(code, message, extra = {}) {
    super(message);
    this.name = 'StatementProcessingError';
    this.code = code;
    Object.assign(this, extra);
  }
}

/**
 * @param {object} extracted  output of extractPdfText()
 * @param {object} opts
 * @param {string} [opts.bankChoice='auto']  'auto' or a parser id
 * @param {{name:string,size:number}} [opts.file]
 */
export function processStatement(extracted, opts = {}) {
  const bankChoice = opts.bankChoice || 'auto';
  const firstPageText = extracted.pages[0]?.lines.map((l) => l.text).join('\n') || '';
  const detection = detectBank(firstPageText);
  const warnings = [];

  let parser;
  if (bankChoice === 'auto') {
    parser = detection.best;
    if (!parser) {
      const names = detection.candidates.map((c) => c.parser.shortName).join(', ');
      throw new StatementProcessingError(
        'BANK_NOT_DETECTED',
        detection.ambiguous
          ? `The bank could not be identified with certainty (matches: ${names}). Please select the bank manually.`
          : 'The bank could not be identified from this statement. Select the bank manually, or choose "Other bank (generic)" to try the generic column reader.',
        { candidates: detection.candidates.map((c) => ({ id: c.parser.id, score: c.score })) }
      );
    }
  } else {
    parser = getParser(bankChoice);
    if (!parser) throw new StatementProcessingError('UNKNOWN_PARSER', `Unknown bank parser "${bankChoice}".`);
    if (detection.best && detection.best.id !== parser.id && parser.id !== 'generic') {
      warnings.push(`You selected ${parser.shortName}, but the statement looks like ${detection.best.shortName}.`);
    }
  }

  const result = parser.parse(extracted);
  if (!result.ok) {
    const err = result.errors[0];
    throw new StatementProcessingError(err.code, `${parser.shortName}: ${err.message}`, { lineReport: result.lineReport });
  }

  const meta = parser.getStatementMetadata(extracted.fullText);
  const transactions = normalizeRawRows(result.rawRows);

  // Opening/closing: printed text first, then a summary block, then table B/F rows; flag disagreements.
  const summary = result.tableMeta.summary || {};
  if (meta.openingBalance === null && summary.openingBalance !== undefined) meta.openingBalance = summary.openingBalance;
  if (meta.closingBalance === null && summary.closingBalance !== undefined) meta.closingBalance = summary.closingBalance;
  let openingBalance = meta.openingBalance;
  let openingSource = openingBalance !== null ? 'statement' : 'missing';
  const tOpen = result.tableMeta.openingBalance;
  if (openingBalance === null && tOpen !== null) { openingBalance = tOpen; openingSource = 'table'; }
  else if (openingBalance !== null && tOpen !== null && toPaise(openingBalance) !== toPaise(tOpen)) {
    warnings.push(`Opening balance in summary (${openingBalance}) differs from opening row in table (${tOpen}).`);
  }
  let closingBalance = meta.closingBalance;
  let closingSource = closingBalance !== null ? 'statement' : 'missing';
  const tClose = result.tableMeta.closingBalance;
  if (closingBalance === null && tClose !== null) { closingBalance = tClose; closingSource = 'table'; }
  else if (closingBalance !== null && tClose !== null && toPaise(closingBalance) !== toPaise(tClose)) {
    warnings.push(`Closing balance in summary (${closingBalance}) differs from closing row in table (${tClose}).`);
  }

  // A parser may support several layouts; its result can say whether the layout it read was verified.
  const verified = typeof result.layoutVerified === 'boolean' ? result.layoutVerified : parser.verified;
  if (!verified) {
    warnings.unshift(`The ${parser.shortName} parser has not yet been verified against real ${parser.shortName} statements. Check every transaction before using the data.`);
  } else if (parser.testedOn) {
    warnings.unshift(`${parser.shortName} parser tested on: ${parser.testedOn}. Other ${parser.shortName} statement formats may differ — review before use.`);
  }

  const dates = transactions.map((t) => t.transactionDate).filter(Boolean).sort();
  const statement = {
    id: `stmt_${Date.now().toString(36)}`,
    bankId: parser.id,
    bankName: parser.bankName,
    bankShortName: parser.shortName,
    parserVerified: verified,
    detectedBankId: detection.best?.id || null,
    maskedAccount: maskAccountNumber(meta.accountNumberRaw),
    accountHolder: meta.accountHolder || '',
    periodFrom: meta.periodFrom || dates[0] || null,
    periodTo: meta.periodTo || dates[dates.length - 1] || null,
    periodSource: meta.periodFrom ? 'statement' : dates.length ? 'transactions' : 'missing',
    openingBalance,
    openingSource,
    closingBalance,
    closingSource,
    tableTotals: summary.totalDebit !== undefined || summary.totalCredit !== undefined
      ? { debit: summary.totalDebit ?? null, credit: summary.totalCredit ?? null }
      : result.tableMeta.totals,
    tableCounts: summary.drCount !== undefined || summary.crCount !== undefined
      ? { debit: summary.drCount ?? null, credit: summary.crCount ?? null }
      : null,
    fileName: opts.file?.name || '',
    fileSize: opts.file?.size || 0,
    pageCount: extracted.pageCount,
    processedAt: new Date().toISOString(),
    parserVersion: PARSER_VERSION,
    userConfirmed: false
  };

  return {
    statement,
    transactions,
    report: {
      warnings: [...warnings, ...result.warnings],
      columns: result.columns,
      lineReport: result.lineReport
    }
  };
}
