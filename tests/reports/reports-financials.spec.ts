import { statSync } from 'node:fs';

import { expect, test } from '../../fixtures';
import { ReportPage } from '../../pages/report.page';

test.describe('Financial & Book reports', () => {
  test('Trial Balance generates and displays account totals and balance status', async ({ page }) => {
    const rp = new ReportPage(page);
    await rp.open('trial-balance');
    await rp.afterResponse('GET', '/reports/trial-balance', () => rp.generate.click());

    await expect(page.getByRole('columnheader', { name: 'GL Code' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Totals', exact: true })).toBeVisible();
    await expect(page.getByText(/^(Balanced|Unbalanced)$/)).toBeVisible();
  });

  test('Income Statement generates Revenue, COGS, Gross Profit, and Operating Expenses', async ({ page }) => {
    const rp = new ReportPage(page);
    await rp.open('income-statement');
    await rp.afterResponse('GET', '/reports/income-statement', () => rp.generate.click());

    await expect(page.getByRole('heading', { name: 'Revenue' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Cost of Goods Sold' })).toBeVisible();
    await expect(page.getByText('Gross Profit')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Operating Expenses' })).toBeVisible();
    await expect(page.getByText(/^Net (Profit|Loss)$/)).toBeVisible();
  });

  test('Balance Sheet generates Assets, Liabilities, and Equity sections', async ({ page }) => {
    const rp = new ReportPage(page);
    await rp.open('balance-sheet');
    await rp.afterResponse('GET', '/reports/balance-sheet', () => rp.generate.click());

    await expect(page.getByText('Balance Sheet as at')).toBeVisible();
    await expect(page.getByText('Assets', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Liabilities', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Equity', { exact: true }).first()).toBeVisible();
  });

  test('Subledger Reconciliation generates control account comparison and status badge', async ({ page }) => {
    const rp = new ReportPage(page);
    await rp.open('subledger-reconciliation');
    await rp.afterResponse('GET', '/reports/reconciliation/subledger', () => rp.generate.click());

    await expect(page.getByRole('columnheader', { name: 'GL Balance' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Subledger Total' })).toBeVisible();
    await expect(page.getByText(/^(BALANCED|UNBALANCED)$/)).toBeVisible();
  });

  test('Day Book fetches entries for the selected range', async ({ page }) => {
    const rp = new ReportPage(page);
    await rp.open('day-book', rp.fetch);
    await rp.afterResponse('GET', '/reports/day-book', () => rp.fetch.click());

    await expect(page.getByText(/\d+ entries/)).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Transaction Group' })).toBeVisible();
  });
});

test.describe('Aging reports', () => {
  test('Debtor Aging loads aging buckets and totals', async ({ page }) => {
    const rp = new ReportPage(page);
    const debtorBtn = page.getByRole('button', { name: 'Debtor Aging' });
    await rp.open('debtor-aging', debtorBtn);
    await rp.afterResponse('GET', '/reports/aging/debtors', () => debtorBtn.click());

    await expect(page.getByRole('columnheader', { name: '0–30 days' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Over 90 days' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Totals', exact: true })).toBeVisible();
  });

  test('Creditor Aging loads aging buckets and totals', async ({ page }) => {
    const rp = new ReportPage(page);
    const creditorBtn = page.getByRole('button', { name: 'Creditor Aging' });
    await rp.open('creditor-aging', creditorBtn);
    await rp.afterResponse('GET', '/reports/aging/creditors', () => creditorBtn.click());

    await expect(page.getByRole('columnheader', { name: '0–30 days' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Totals', exact: true })).toBeVisible();
  });

  test('Advance Aging generates customer and supplier advance reports and downloads Excel', async ({ page }) => {
    const rp = new ReportPage(page);
    await rp.open('advance-aging');
    await expect(rp.excel).toBeHidden();

    await rp.afterResponse('GET', '/reports/aging/customer-advances', () => rp.generate.click());
    await expect(rp.excel).toBeVisible();
    await expect(rp.print).toBeVisible();

    const customerXlsx = await rp.downloadExcel();
    expect(customerXlsx.suggestedFilename()).toMatch(/\.xlsx$/);
    expect(statSync(await customerXlsx.path()).size).toBeGreaterThan(1000);

    await rp.afterResponse('GET', '/reports/aging/supplier-advances', () =>
      page.getByLabel('Supplier Advances').click(),
    );
    const supplierXlsx = await rp.downloadExcel();
    expect(supplierXlsx.suggestedFilename()).toMatch(/\.xlsx$/);
    expect(statSync(await supplierXlsx.path()).size).toBeGreaterThan(1000);
  });
});
