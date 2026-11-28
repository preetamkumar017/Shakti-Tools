/**
 * State Bank of India — identification + generic column engine.
 * STATUS: UNVERIFIED. Tested only against clearly-labelled SYNTHETIC fixtures.
 * Add `extraAliases` and set `verified: true` only after testing real SBI e-statements.
 */
import { createTableParser } from './baseParser.js';

export default createTableParser({
  id: 'sbi',
  bankName: 'State Bank of India (SBI)',
  shortName: 'SBI',
  verified: false,
  nameKeywords: ['State Bank of India'],
  ifscPrefix: 'SBIN',
  otherKeywords: ['onlinesbi', 'sbi.co.in']
});
