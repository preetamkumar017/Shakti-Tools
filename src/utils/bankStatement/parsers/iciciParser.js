/**
 * ICICI Bank — identification + generic column engine.
 * STATUS: UNVERIFIED. Tested only against clearly-labelled SYNTHETIC fixtures.
 * Add `extraAliases` and set `verified: true` only after testing real ICICI statements.
 */
import { createTableParser } from './baseParser.js';

export default createTableParser({
  id: 'icici',
  bankName: 'ICICI Bank',
  shortName: 'ICICI',
  verified: false,
  nameKeywords: ['ICICI Bank'],
  ifscPrefix: 'ICIC',
  otherKeywords: ['icicibank.com']
});
