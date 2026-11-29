/**
 * Print with a temporary page style.
 *
 * Every tool uses the same <style id>, so a new print always replaces whatever the
 * previous print injected (e.g. the cheque's 203×89 mm @page can never leak into an
 * A4 invoice), and the style is removed again on `afterprint`.
 */
const STYLE_ID = 'shakti-print-page';

export const A4_PAGE_CSS = '@media print { @page { size: A4 portrait; margin: 10mm; } }';

export function printWithPageStyle(css, { delay = 0 } = {}) {
  document.getElementById(STYLE_ID)?.remove();
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = css;
  document.head.appendChild(style);

  const cleanup = () => {
    window.removeEventListener('afterprint', cleanup);
    style.remove();
  };
  window.addEventListener('afterprint', cleanup);

  if (delay > 0) window.setTimeout(() => window.print(), delay);
  else window.print();
}

export const printA4 = () => printWithPageStyle(A4_PAGE_CSS);

/** Fired by the top bar's Print button; the open document tool runs its checks, then prints. */
export const PRINT_DOC_EVENT = 'shakti:print-doc';
