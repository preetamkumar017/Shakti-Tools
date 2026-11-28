/**
 * Generic column parser for banks without a dedicated module.
 * Never auto-selected — the user must choose it manually. Always UNVERIFIED.
 */
import { createTableParser } from './baseParser.js';

export default createTableParser({
  id: 'generic',
  bankName: 'Other bank (generic column layout)',
  shortName: 'Generic',
  verified: false,
  manualOnly: true,
  nameKeywords: []
});
