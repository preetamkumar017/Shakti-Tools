/**
 * Bank of Baroda — identification + generic column engine.
 * STATUS: VERIFIED only for the BOB loan-account transaction history layout (Nov 2026). Savings/current layouts untested.
 */
import { createTableParser } from './baseParser.js';

export default createTableParser({
  id: 'bob',
  bankName: 'Bank of Baroda (BOB)',
  shortName: 'BOB',
  verified: true,
  testedOn: 'Bank of Baroda loan-account transaction history (1 page): running balance matched. Savings/current statements not yet tested',
  nameKeywords: ['Bank of Baroda'],
  ifscPrefix: 'BARB',
  otherKeywords: ['bankofbaroda']
});
