/**
 * Bank of Baroda — identification + generic column engine.
 * STATUS: UNVERIFIED. Tested only against clearly-labelled SYNTHETIC fixtures.
 * Add `extraAliases` and set `verified: true` only after testing real BOB statements.
 */
import { createTableParser } from './baseParser.js';

export default createTableParser({
  id: 'bob',
  bankName: 'Bank of Baroda (BOB)',
  shortName: 'BOB',
  verified: false,
  nameKeywords: ['Bank of Baroda'],
  ifscPrefix: 'BARB',
  otherKeywords: ['bankofbaroda']
});
