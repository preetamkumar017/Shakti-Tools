/**
 * HDFC Bank — identification + generic column engine.
 * STATUS: UNVERIFIED. Tested only against clearly-labelled SYNTHETIC fixtures.
 * Add `extraAliases` and set `verified: true` only after testing real HDFC statements.
 */
import { createTableParser } from './baseParser.js';

export default createTableParser({
  id: 'hdfc',
  bankName: 'HDFC Bank',
  shortName: 'HDFC',
  verified: false,
  nameKeywords: ['HDFC Bank'],
  ifscPrefix: 'HDFC',
  otherKeywords: ['hdfcbank.com']
});
