/**
 * Converts positioned PDF.js text items into words and lines.
 * Pure functions — no PDF.js dependency — so they are unit-testable.
 *
 * Item shape (from pdfExtractor): { str, x, y, w, h }
 *   x,y = baseline origin in PDF user space (y grows upwards), w = width, h = font height.
 */

/**
 * Merge items that sit on the same baseline with a tiny gap into one word.
 * Handles PDFs that emit one item per glyph.
 */
export function mergeItemsIntoWords(items) {
  const sorted = [...items].sort((a, b) => a.x - b.x);
  const words = [];
  for (const it of sorted) {
    const text = it.str;
    if (!text || !text.trim()) continue;
    const prev = words[words.length - 1];
    const h = it.h || prev?.h || 8;
    if (prev) {
      const gap = it.x - prev.xEnd;
      if (gap < h * 0.12 && gap > -h * 0.5) {
        prev.parts.push({ str: text, x: it.x, xEnd: it.x + it.w });
        prev.text += text;
        prev.xEnd = Math.max(prev.xEnd, it.x + it.w);
        continue;
      }
      if (gap < h * 0.4 && gap >= h * 0.12) {
        // a normal inter-word space inside the same phrase
        prev.parts.push({ str: text, x: it.x, xEnd: it.x + it.w });
        prev.text += ' ' + text.trimStart();
        prev.xEnd = Math.max(prev.xEnd, it.x + it.w);
        continue;
      }
    }
    // `parts` keeps the original PDF items, for layouts whose cells sit closer together
    // than a word gap (see parsers/stackedCellTable.js).
    words.push({ text: text, x: it.x, xEnd: it.x + it.w, y: it.y, h, parts: [{ str: text, x: it.x, xEnd: it.x + it.w }] });
  }
  for (const w of words) w.text = w.text.replace(/\s+/g, ' ').trim();
  return words.filter((w) => w.text);
}

/**
 * Group items into lines (top → bottom), each line's words sorted left → right.
 * @returns {Array<{ y:number, h:number, words:Array, text:string }>}
 */
export function groupItemsIntoLines(items) {
  const valid = items.filter((it) => it && typeof it.str === 'string' && it.str.trim() && Number.isFinite(it.x) && Number.isFinite(it.y));
  const sorted = [...valid].sort((a, b) => b.y - a.y || a.x - b.x);
  const clusters = [];
  for (const it of sorted) {
    const h = it.h || 8;
    const last = clusters[clusters.length - 1];
    if (last && Math.abs(last.y - it.y) <= Math.max(h, last.h) * 0.45) {
      last.items.push(it);
      last.h = Math.max(last.h, h);
    } else {
      clusters.push({ y: it.y, h, items: [it] });
    }
  }
  return clusters.map((c) => {
    const words = mergeItemsIntoWords(c.items);
    return { y: c.y, h: c.h, words, text: words.map((w) => w.text).join(' ') };
  }).filter((l) => l.words.length > 0);
}
