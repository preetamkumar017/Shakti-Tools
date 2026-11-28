/**
 * Bank Statement Converter — shared constants.
 */

// Bump when parsing/normalisation output changes, so older saved drafts can be flagged.
export const PARSER_VERSION = '1.1.0';

export const STORAGE_KEYS = {
  HISTORY: 'shakti_tools_bank_statement_history',
  DRAFTS: 'shakti_tools_bank_statement_drafts',
  SETTINGS: 'shakti_tools_bank_statement_settings',
  PARSER_VERSION: 'shakti_tools_bank_statement_parser_version'
};

export const MAX_HISTORY_ENTRIES = 25;

export const TXN_STATUS = {
  VERIFIED: 'verified',
  REVIEW: 'review',
  FAILED: 'failed'
};

export const TXN_STATUS_LABEL = {
  verified: 'Verified',
  review: 'Needs Review',
  failed: 'Failed Validation'
};

// Line classifications produced by the table engine. Every extracted line gets exactly one.
export const LINE_KIND = {
  HEADER: 'header',
  ROW: 'row',
  CONTINUATION: 'continuation',
  METADATA: 'metadata',
  SKIPPED: 'skipped',
  UNPARSED: 'unparsed'
};

export const TALLY_NOTICE =
  "Note: Exported Excel/CSV files are for transaction review and data exchange. Tally Auto-BRS compatibility depends on the bank's supported import format and Tally release. For supported versions, the original PDF may be imported through Docs by Ira.";
