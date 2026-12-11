import { statSync } from 'node:fs';

import { expect, test } from '../../fixtures';
import { ReportPage } from '../../pages/report.page';
import { createSalesInvoice } from '../_arrange';

test.describe('Customer Ledger & Date Wise Receipt reports', () => {
  test('legacy /reports/customer-wise-accounts redirects to /reports/customer-ledger', async ({ page }) => {
    await page.goto('/reports/customer-wise-accounts');
    await expect(page).toHaveURL(/\/reports\/customer-ledger$/);
  });

  test('Customer Ledger requires customer, lists invoiced transaction, and downloads Excel', async ({ page, api }) => {
    const inv = await createSalesInvoice(api);
    const rp = new ReportPage(page);
    await rp.open('customer-ledger');
    await expect(rp.generate).toBeDisabled();
    await expect(rp.excel).toBeHidden();

    await page.locator('app-customer-search').getByRole('textbox').fill(inv.customer.name);
    const escaped = inv.customer.name.replace(/[()]/g, '\\$&');
    await page
      .getByRole('option', { name: new RegExp(escaped) })
      .or(page.getByRole('button', { name: new RegExp(escaped) }))
      .first()
      .click();
    await expect(rp.generate).toBeEnabled();

    await rp.afterResponse('GET', '/reports/customer-wise-accounts', () => rp.generate.click());
    await expect(rp.dataRows().filter({ hasText: inv.invoiceNumber }).first()).toBeVisible();
    await expect(rp.excel).toBeVisible();
    await expect(rp.print).toBeVisible();

    const download = await rp.downloadExcel();
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
    expect(statSync(await download.path()).size).toBeGreaterThan(1000);
  });

  test('Date Wise Receipt generates report and downloads Excel', async ({ page }) => {
    const rp = new ReportPage(page);
    await rp.open('date-wise-receipt');
    await expect(rp.excel).toBeHidden();

    await rp.afterResponse('GET', '/reports/date-wise-receipt', () => rp.generate.click());
    await expect(rp.excel).toBeVisible();
    await expect(rp.print).toBeVisible();

    const download = await rp.downloadExcel();
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
    expect(statSync(await download.path()).size).toBeGreaterThan(1000);
  });
});

test.describe('Inventory & Category Profit reports', () => {
  test('Stock Between Dates generates stock movement and downloads Excel', async ({ page }) => {
    const rp = new ReportPage(page);
    await rp.open('stock-between-dates');
    await rp.afterResponse('GET', '/reports/stock-between-dates', () => rp.generate.click());

    await expect(rp.dataRows().first()).toBeVisible();
    await expect(rp.excel).toBeVisible();
    await expect(rp.print).toBeVisible();

    const download = await rp.downloadExcel();
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
    expect(statSync(await download.path()).size).toBeGreaterThan(1000);
  });

  test('Stock Summary refreshes stock data, supports quick filter, and downloads Excel', async ({ page }) => {
    const rp = new ReportPage(page);
    await rp.open('stock-summary', rp.refresh);
    await rp.afterResponse('GET', '/reports/stock-summary', () => rp.refresh.click());

    await expect(rp.dataRows().first()).toBeVisible();
    await expect(rp.quickFilter).toBeVisible();
    await expect(rp.excel).toBeVisible();
    await expect(rp.print).toBeVisible();

    const download = await rp.downloadExcel();
    expect(download.suggestedFilename()).toMatch(/^Stock_Summary_\d{4}-\d{2}-\d{2}\.xlsx$/);
    expect(statSync(await download.path()).size).toBeGreaterThan(1000);
  });

  test('Profit by Category generates category margins and downloads Excel', async ({ page, api }) => {
    await createSalesInvoice(api);
    const rp = new ReportPage(page);
    await rp.open('profit-by-category');
    await rp.afterResponse('GET', '/reports/profit-by-category', () => rp.generate.click());

    await expect(rp.dataRows().first()).toBeVisible();
    await expect(rp.quickFilter).toBeVisible();
    await expect(rp.excel).toBeVisible();
    await expect(rp.print).toBeVisible();

    const download = await rp.downloadExcel();
    expect(download.suggestedFilename()).toMatch(/^Profit_By_Category_\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.xlsx$/);
    expect(statSync(await download.path()).size).toBeGreaterThan(1000);
  });

  test('Product Price Report loads products, filters by Stock Mode, and downloads Excel', async ({ page }) => {
    const rp = new ReportPage(page);
    const stockMode = page.locator('#stockMode');
    await rp.afterResponse('GET', '/reports/product-price-report', () => rp.open('product-price-report', stockMode));

    await expect(rp.dataRows().first()).toBeVisible();
    await expect(rp.excel).toBeVisible();
    await expect(rp.print).toBeVisible();

    await rp.afterResponse('GET', '/reports/product-price-report', () => stockMode.selectOption('in_stock'));
    await expect(rp.excel).toBeVisible();

    const download = await rp.downloadExcel();
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
    expect(statSync(await download.path()).size).toBeGreaterThan(1000);
  });
});
