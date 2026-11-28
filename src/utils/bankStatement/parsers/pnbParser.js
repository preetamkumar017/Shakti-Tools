/**
 * Punjab National Bank — identification + generic column engine.
 * STATUS: UNVERIFIED. Tested only against clearly-labelled SYNTHETIC fixtures.
 * Add `extraAliases` and set `verified: true` only after testing real PNB statements.
 */
import { createTableParser } from './baseParser.js';

export default createTableParser({
  id: 'pnb',
  bankName: 'Punjab National Bank (PNB)',
  shortName: 'PNB',
  verified: false,
  nameKeywords: ['Punjab National Bank'],
  ifscPrefix: 'PUNB',
  otherKeywords: ['pnbindia.in', 'pnb.bank.in']
});
