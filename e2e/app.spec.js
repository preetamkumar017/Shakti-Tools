import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { writePdf } from '../tests/bank-statement/fixtures/pdfWriter.js';
import { fixtureA } from '../tests/bank-statement/fixtures/syntheticStatements.js';

const ROUTES = ['', 'cheque', 'receipt', 'calculator', 'converter', 'bank-statement', 'invoice', 'quotation', 'challan', 'salary', 'privacy', 'terms'];

/** Collect console errors, page errors and CSP violations; stub window.print. */
async function instrument(page) {
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  await page.addInitScript(() => {
    window.__prints = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`);
    });
    window.print = () => {
      window.__prints.push(document.getElementById('shakti-print-page')?.textContent || '');
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  return problems;
}

for (const route of ROUTES) {
  test(`renders /${route} with no errors or CSP violations`, async ({ page }) => {
    const problems = await instrument(page);
    await page.goto(`/${route}`);
    await expect(page.locator('#main-content')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(problems).toEqual([]);
  });
}

test('unknown URL shows the not-found page; old #/ links still work', async ({ page }) => {
  await instrument(page);
  await page.goto('/does-not-exist');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await page.goto('/#/invoice');
  await expect(page).toHaveURL(/\/invoice$/);
  await expect(page.getByText('TAX INVOICE', { exact: true })).toBeVisible();
});

test('in-app navigation updates URL, title and canonical; back button works', async ({ page }) => {
  await instrument(page);
  await page.goto('/');
  await page.locator('#sidebar').getByRole('link', { name: /GST Tax Invoice/ }).click();
  await expect(page).toHaveURL(/\/invoice$/);
  await expect(page).toHaveTitle(/GST Invoice Generator/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://dealyusetool.shakticodelabs.com/invoice');
  await expect(page.locator('#tool-info-title')).toHaveText('About this tool');
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(page).toHaveTitle(/^Shakti Tools —/);
});

test('pre-rendered HTML has per-page SEO and share-preview tags (no JavaScript needed)', async ({ request }) => {
  const html = await (await request.get('/invoice')).text();
  expect(html).toContain('<title>GST Invoice Generator');
  expect(html).toContain('<link rel="canonical" href="https://dealyusetool.shakticodelabs.com/invoice">');
  expect(html).toContain('property="og:image" content="https://dealyusetool.shakticodelabs.com/og/invoice.jpg"');
  expect(html).toContain('name="twitter:card" content="summary_large_image"');
  expect(html).toContain('"@type":"FAQPage"');
  expect(html).toMatch(/<h1>Free GST tax invoice generator<\/h1>/);

  const og = await request.get('/og/invoice.jpg');
  expect(og.headers()['content-type']).toContain('image/jpeg');

  const sitemap = await (await request.get('/sitemap.xml')).text();
  for (const path of ['/', '/invoice', '/cheque', '/bank-statement', '/about']) {
    expect(sitemap).toContain(`<loc>https://dealyusetool.shakticodelabs.com${path}</loc>`);
  }
  expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap: https://dealyusetool.shakticodelabs.com/sitemap.xml');

  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest.name).toContain('Shakti Tools');
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true);
  expect((await request.get('/favicon.ico')).ok()).toBe(true);
  expect((await request.get('/apple-touch-icon.png')).ok()).toBe(true);
});

test('works offline after the first visit (service worker)', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now controlled by the service worker
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await page.goto('/invoice'); // cache the invoice chunk
  await expect(page.getByText('TAX INVOICE', { exact: true })).toBeVisible();
  await context.setOffline(true);
  await page.goto('/salary'); // never visited — served from the cached app shell
  await expect(page.getByText('Net Salary Payable')).toBeVisible();
  // Navigate inside the app (same document), as a user would, so a leftover cheque style would still be present
  await page.locator('#sidebar').getByRole('link', { name: /GST Tax Invoice/ }).click();
  await expect(page.getByText('TAX INVOICE', { exact: true })).toBeVisible();
  await context.setOffline(false);
});

test('share menu offers WhatsApp with the tool link', async ({ page }) => {
  await instrument(page);
  await page.goto('/cheque');
  await page.getByRole('button', { name: 'Share this tool' }).click();
  const wa = page.getByRole('menuitem', { name: /WhatsApp/ });
  await expect(wa).toHaveAttribute('href', /wa\.me\/\?text=.*dealyusetool\.shakticodelabs\.com%2Fcheque/);
});

test('production security headers are sent', async ({ request }) => {
  const res = await request.get('/');
  const h = res.headers();
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['content-security-policy']).not.toContain('fonts.googleapis.com');
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['x-content-type-options']).toBe('nosniff');
});

test('corrupt saved data does not crash a tool', async ({ page }) => {
  const problems = await instrument(page);
  await page.addInitScript(() => {
    localStorage.setItem('shakti_tools_invoice_data', '{"seller": null, "items": "broken"');
    localStorage.setItem('shakti_tools_salary_data', JSON.stringify({ earnings: { basic: 'abc' } }));
  });
  await page.goto('/invoice');
  await expect(page.getByText('TAX INVOICE', { exact: true })).toBeVisible();
  await page.goto('/salary');
  await expect(page.getByText('Net Salary Payable')).toBeVisible();
  expect(problems).toEqual([]);
});

test('cheque: invalid amount blocks printing; valid cheque prints at cheque size and logs once', async ({ page }) => {
  await instrument(page);
  await page.goto('/cheque');
  const amount = page.locator('#input-amount');
  await amount.fill('-500');
  await expect(page.getByText('Amount must be more than ₹0.')).toBeVisible();
  await page.getByRole('button', { name: /Print Cheque/ }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Fix these before printing');
  await page.getByRole('button', { name: 'OK' }).click();
  expect(await page.evaluate(() => window.__prints.length)).toBe(0);

  await amount.fill('125450.50');
  await expect(page.locator('.words-preview')).toContainText('One Lakh Twenty Five Thousand Four Hundred and Fifty Rupees and Fifty Paise Only');
  const printBtn = page.getByRole('button', { name: /Print Cheque/ });
  await printBtn.dblclick();
  await expect.poll(() => page.evaluate(() => window.__prints.length)).toBe(1);
  const css = await page.evaluate(() => window.__prints[0]);
  expect(css).toMatch(/size: 20\d(\.\d+)?mm/);
  await expect(page.locator('#cheque-history-table tbody tr')).toHaveCount(1);
  // style is removed after printing
  expect(await page.evaluate(() => !!document.getElementById('shakti-print-page'))).toBe(false);
});

test('after a cheque print, an invoice still prints on A4', async ({ page }) => {
  await instrument(page);
  await page.goto('/cheque');
  await page.getByRole('button', { name: /Print Cheque/ }).click();
  await expect.poll(() => page.evaluate(() => window.__prints.length)).toBe(1);
  // Navigate inside the app (same document), as a user would, so a leftover cheque style would still be present
  await page.locator('#sidebar').getByRole('link', { name: /GST Tax Invoice/ }).click();
  await expect(page.getByText('TAX INVOICE', { exact: true })).toBeVisible();
  await page.locator('.top-navbar').getByRole('button', { name: /Print \/ Save PDF/ }).click();
  // The top-bar Print runs the document's checks (sample data → confirmation first)
  await expect(page.getByRole('alertdialog')).toContainText('Check before printing');
  await page.getByRole('button', { name: 'Print anyway' }).click();
  await expect.poll(() => page.evaluate(() => window.__prints.length)).toBe(2);
  const css = await page.evaluate(() => window.__prints.at(-1));
  expect(css).toContain('size: A4');
});

test('invoice: clear removes saved details; GSTIN picks the state', async ({ page }) => {
  await instrument(page);
  await page.goto('/invoice');
  await expect(page.locator('.sample-watermark')).toBeVisible();
  await page.getByRole('button', { name: '🧹 Clear' }).click();
  await page.getByRole('button', { name: 'Clear all fields' }).click();
  await expect(page.locator('.sample-watermark')).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('shakti_tools_invoice_data')));
  expect(saved.seller.name).toBe('');
  expect(saved.bankDetails.accountNo).toBe('');
  await page.getByLabel('Buyer GSTIN (Optional for B2C)').fill('18AAPFU0939F1ZV');
  await expect(page.getByLabel('Buyer State')).toHaveValue('18'); // Assam
});

test('bank statement: synthetic PDF → transactions → CSV and Excel downloads (under CSP)', async ({ page }) => {
  const problems = await instrument(page);
  await page.goto('/bank-statement');
  const pdf = Buffer.from(writePdf(fixtureA().pages));
  await page.locator('input[type="file"]').first().setInputFiles({ name: 'synthetic.pdf', mimeType: 'application/pdf', buffer: pdf });
  await page.getByRole('button', { name: /Process Statement/ }).click();
  await expect(page.locator('table.bs-table tbody tr').first()).toBeVisible({ timeout: 20_000 });

  const csvDl = page.waitForEvent('download');
  await page.getByRole('button', { name: /Export CSV/ }).click();
  expect((await csvDl).suggestedFilename()).toMatch(/\.csv$/);

  const xlsxDl = page.waitForEvent('download');
  await page.getByRole('button', { name: /Export Excel/ }).click();
  expect((await xlsxDl).suggestedFilename()).toMatch(/\.xlsx$/);
  expect(problems).toEqual([]);
});

test('accessibility: no critical axe violations on main screens', async ({ page }) => {
  await instrument(page);
  for (const route of ['', 'cheque', 'invoice', 'calculator', 'privacy', 'about', 'nope']) {
    await page.goto(`/${route}`);
    await page.waitForLoadState('networkidle');
    const results = await new AxeBuilder({ page }).analyze();
    const critical = results.violations.filter((v) => v.impact === 'critical');
    expect(critical.map((v) => `${route}: ${v.id} (${v.nodes.length})`)).toEqual([]);
  }
});

test.describe('phone (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('no page scrolls sideways', async ({ page }) => {
    for (const route of ['', 'cheque', 'calculator', 'invoice', 'salary', 'bank-statement', 'about']) {
      await page.goto(`/${route}`);
      await page.waitForLoadState('networkidle');
      const { sw, vw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth }));
      expect(sw, `/${route}`).toBeLessThanOrEqual(vw);
    }
  });

  test('menu drawer opens, navigates and closes', async ({ page }) => {
    await page.goto('/invoice');
    await expect(page.locator('#sidebar')).not.toBeInViewport();
    await page.getByRole('button', { name: 'Open menu' }).click();
    await expect(page.locator('#sidebar')).toBeInViewport();
    await page.locator('#sidebar').getByRole('link', { name: /Salary Slip/ }).click();
    await expect(page).toHaveURL(/\/salary$/);
    await expect(page.locator('#sidebar')).not.toBeInViewport();
  });
});
