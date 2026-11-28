/**
 * Parser registry. To support a new bank: create parsers/<bank>Parser.js with
 * createTableParser({...}) and add one registerParser() line below.
 * The extraction engine does not need to change.
 */
import sbi from './parsers/sbiParser.js';
import hdfc from './parsers/hdfcParser.js';
import pnb from './parsers/pnbParser.js';
import icici from './parsers/iciciParser.js';
import bob from './parsers/bobParser.js';
import indusind from './parsers/indusindParser.js';
import generic from './parsers/genericParser.js';

const registry = new Map();

export function registerParser(parser) {
  for (const fn of ['detect', 'parse', 'getStatementMetadata']) {
    if (typeof parser?.[fn] !== 'function') throw new Error(`Parser "${parser?.id}" is missing ${fn}()`);
  }
  registry.set(parser.id, parser);
}

export function getParser(id) {
  return registry.get(id) || null;
}

export function listParsers() {
  return [...registry.values()];
}

[sbi, hdfc, pnb, icici, bob, indusind, generic].forEach(registerParser);
