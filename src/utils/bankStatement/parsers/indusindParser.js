/**
 * IndusInd Bank — identification + generic column engine.
 * STATUS: VERIFIED on one real IndusInd current-account statement (Nov 2026). Regression: tests/bank-statement/realLayouts.test.js (anonymised).
 */
import { createTableParser } from './baseParser.js';

export default createTableParser({
  id: 'indusind',
  bankName: 'IndusInd Bank',
  shortName: 'IndusInd',
  verified: true,
  testedOn: 'IndusInd current-account statement (21 pages, 240 transactions): running balance matched on every row',
  nameKeywords: ['IndusInd Bank'],
  ifscPrefix: 'INDB',
  otherKeywords: ['indusind.com']
});
