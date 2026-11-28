import { groupItemsIntoLines } from '../../src/utils/bankStatement/textLayout.js';

/** Turn fixture pages (raw items) into the extractor's output shape, without PDF.js. */
export function toExtracted(pages) {
  const ps = pages.map((p, i) => ({ pageNumber: i + 1, lines: groupItemsIntoLines(p.items) }));
  return { pageCount: ps.length, pages: ps, fullText: ps.map((p) => p.lines.map((l) => l.text).join('\n')).join('\n'), charCount: 1000 };
}
