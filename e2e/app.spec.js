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
  test(`renders #/${route || '(dashboard)'} with no errors or CSP violations`, async ({ page }) => {
    const problems = await instrument(page);
    await page.goto(`/#/${route}`);
    await expect(page.locator('#main-content')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(problems).toEqual([]);
  });
}

test('unknown route falls back to the dashboard', async ({ page }) => {
  await instrument(page);
  await page.goto('/#/does-not-exist');
  await expect(page.getByText('That page does not exist')).toBeVisible();
  await expect(page).toHaveURL(/#\/$/);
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
  await page.goto('/#/invoice');
  await expect(page.getByText('TAX INVOICE', { exact: true })).toBeVisible();
  await page.goto('/#/salary');
  await expect(page.getByText('Net Salary Payable')).toBeVisible();
  expect(problems).toEqual([]);
});

test('cheque: invalid amount blocks printing; valid cheque prints at cheque size and logs once', async ({ page }) => {
  await instrument(page);
  await page.goto('/#/cheque');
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
  await page.goto('/#/cheque');
  await page.getByRole('button', { name: /Print Cheque/ }).click();
  await expect.poll(() => page.evaluate(() => window.__prints.length)).toBe(1);
  await page.goto('/#/invoice');
  await page.locator('.top-navbar').getByRole('button', { name: /Print \/ Save PDF/ }).click();
  const css = await page.evaluate(() => window.__prints.at(-1));
  expect(css).toContain('size: A4');
});

test('invoice: clear removes saved details; GSTIN picks the state', async ({ page }) => {
  await instrument(page);
  await page.goto('/#/invoice');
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
  await page.goto('/#/bank-statement');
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
  for (const route of ['', 'cheque', 'invoice', 'calculator', 'privacy']) {
    await page.goto(`/#/${route}`);
    await page.waitForLoadState('networkidle');
    const results = await new AxeBuilder({ page }).analyze();
    const critical = results.violations.filter((v) => v.impact === 'critical');
    expect(critical.map((v) => `${route}: ${v.id} (${v.nodes.length})`)).toEqual([]);
  }
});
