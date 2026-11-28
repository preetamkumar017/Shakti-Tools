/**
 * HDFC Bank — identification + generic column engine.
 * STATUS: VERIFIED on one real HDFC current-account statement (Nov 2026). Regression: tests/bank-statement/realLayouts.test.js (anonymised).
 */
import { createTableParser } from './baseParser.js';

export default createTableParser({
  id: 'hdfc',
  bankName: 'HDFC Bank',
  shortName: 'HDFC',
  verified: true,
  testedOn: 'HDFC current-account e-statement (17 pages, 219 transactions): balances, Dr/Cr counts and totals matched',
  nameKeywords: ['HDFC Bank'],
  ifscPrefix: 'HDFC',
  otherKeywords: ['hdfcbank.com']
});
