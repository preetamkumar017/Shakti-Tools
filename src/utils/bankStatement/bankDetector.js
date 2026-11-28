/**
 * Bank identification. Uses only the first page (where the bank's own header
 * sits) so that counter-party bank names inside narrations do not mislead it.
 * A detected bank does NOT mean its layout is supported — the parser decides that.
 */
import { listParsers } from './parserRegistry.js';

export const DETECTION_THRESHOLD = 0.5;

/**
 * @returns {{ best: object|null, candidates: Array<{ parser, score }> }}
 */
export function detectBank(firstPageText) {
  const candidates = listParsers()
    .map((parser) => ({ parser, score: parser.detect(firstPageText) }))
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score);

  const top = candidates[0];
  const ambiguous = !!top && top.score >= DETECTION_THRESHOLD && candidates.length > 1 && candidates[1].score === top.score;
  const best = top && top.score >= DETECTION_THRESHOLD && !ambiguous ? top.parser : null;
  return { best, candidates, ambiguous: !!ambiguous };
}
