/**
 * PDF text extraction with PDF.js — 100% local, no network.
 *
 * PDF.js is loaded lazily (dynamic import) so it is not part of the main bundle.
 * The worker file is imported with Vite's `?url` suffix, which emits it as a hashed
 * asset in dist/ and returns its URL — this works in dev and in production builds.
 */
import { groupItemsIntoLines } from './textLayout.js';

export class PdfPasswordError extends Error {
  constructor(incorrect) {
    super(incorrect ? 'Incorrect PDF password. Please try again.' : 'This PDF is password protected. Enter the password to open it.');
    this.name = 'PdfPasswordError';
    this.incorrect = !!incorrect;
  }
}

export class ScannedPdfError extends Error {
  constructor(pageCount) {
    super('This PDF has no readable text layer — it looks like a scanned or image-only statement. OCR for scanned statements is not supported yet. Please download a text-based (e-statement) PDF from net banking.');
    this.name = 'ScannedPdfError';
    this.pageCount = pageCount;
  }
}

export class InvalidPdfError extends Error {
  constructor(message) {
    super(message || 'The file could not be read as a PDF. It may be damaged or not a PDF.');
    this.name = 'InvalidPdfError';
  }
}

let pdfjsPromise = null;

/** Browser loader: PDF.js + worker URL, cached after first call. */
async function loadBrowserPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    ]).then(([lib, worker]) => {
      lib.GlobalWorkerOptions.workerSrc = worker.default;
      return lib;
    }).catch((err) => {
      pdfjsPromise = null;
      throw err;
    });
  }
  return pdfjsPromise;
}

const MIN_CHARS_PER_PAGE = 25;

/**
 * Extract positioned text from every page.
 *
 * @param {ArrayBuffer|Uint8Array} data  PDF bytes (copied internally; caller's buffer stays usable)
 * @param {object} [opts]
 * @param {string} [opts.password]       used once if the PDF asks for one; never stored
 * @param {(p:{page:number,total:number})=>void} [opts.onProgress]
 * @param {object} [opts.pdfjsLib]       inject PDF.js (Node tests use the legacy build)
 * @returns {Promise<{ pageCount:number, pages:Array<{pageNumber:number, width:number, height:number, lines:Array}>, fullText:string, charCount:number }>}
 */
export async function extractPdfText(data, opts = {}) {
  const { password, onProgress } = opts;
  const pdfjs = opts.pdfjsLib || (await loadBrowserPdfjs());

  const bytes = data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array(data.slice(0));

  const loadingTask = pdfjs.getDocument({
    data: bytes,
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    stopAtErrors: false,
    verbosity: 0 // errors only; standard-font glyph warnings are irrelevant for text extraction
  });

  let passwordAttempted = false;
  let passwordFailure = null;
  loadingTask.onPassword = (updatePassword, reason) => {
    const INCORRECT = pdfjs.PasswordResponses?.INCORRECT_PASSWORD ?? 2;
    if (!passwordAttempted && password) {
      passwordAttempted = true;
      updatePassword(password);
      return;
    }
    passwordFailure = new PdfPasswordError(reason === INCORRECT || passwordAttempted);
    loadingTask.destroy();
  };

  let pdf;
  try {
    pdf = await loadingTask.promise;
  } catch (err) {
    if (passwordFailure) throw passwordFailure;
    if (err?.name === 'PasswordException') throw new PdfPasswordError(err.code === 2);
    if (err?.name === 'InvalidPDFException') throw new InvalidPdfError();
    throw err;
  }

  try {
    const pages = [];
    let charCount = 0;
    const textParts = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items = [];
      for (const it of content.items) {
        if (typeof it.str !== 'string' || !it.str) continue;
        const t = it.transform || [1, 0, 0, 1, 0, 0];
        const h = it.height || Math.hypot(t[2], t[3]) || 8;
        items.push({ str: it.str, x: t[4], y: t[5], w: it.width || 0, h });
        charCount += it.str.replace(/\s/g, '').length;
      }
      const lines = groupItemsIntoLines(items);
      textParts.push(lines.map((l) => l.text).join('\n'));
      pages.push({ pageNumber: p, width: viewport.width, height: viewport.height, lines });
      page.cleanup();
      onProgress?.({ page: p, total: pdf.numPages });
    }

    if (charCount < MIN_CHARS_PER_PAGE * Math.max(1, pdf.numPages) * 0.5 || charCount === 0) {
      throw new ScannedPdfError(pdf.numPages);
    }

    return { pageCount: pdf.numPages, pages, fullText: textParts.join('\n'), charCount };
  } finally {
    try { await pdf.destroy(); } catch { /* already destroyed */ }
  }
}
