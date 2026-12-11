import { statSync } from 'node:fs';

import { expect, test } from '../../fixtures';
import { ReportPage } from '../../pages/report.page';
import { createPurchaseInvoice } from '../_arrange';

test.describe('Purchase reports', () => {
  test('Purchase Register lists a fresh purchase invoice and downloads Excel', async ({ page, api, uid }) => {
    const billNo = uid('PR');
    await createPurchaseInvoice(api, billNo);

    const rp = new ReportPage(page);
    await rp.open('purchase-register');
    await expect(rp.excel).toBeHidden();

    await rp.afterResponse('GET', '/reports/purchase-register', () => rp.generate.click());
    await expect(rp.dataRows().filter({ hasText: billNo }).first()).toBeVisible();
    await expect(rp.excel).toBeVisible();
    await expect(rp.print).toBeVisible();

    const download = await rp.downloadExcel();
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
    expect(statSync(await download.path()).size).toBeGreaterThan(1000);
  });

  test('GST Purchase by Supplier lists a fresh purchase invoice and downloads Excel', async ({ page, api, uid }) => {
    const billNo = uid('GP');
    await createPurchaseInvoice(api, billNo);

    const rp = new ReportPage(page);
    await rp.open('gst-purchase-by-supplier');
    await expect(rp.excel).toBeHidden();

    await rp.afterResponse('GET', '/reports/gst-purchase-by-supplier', () => rp.generate.click());
    await expect(rp.dataRows().filter({ hasText: billNo }).first()).toBeVisible();
    await expect(rp.excel).toBeVisible();
    await expect(rp.print).toBeVisible();

    const download = await rp.downloadExcel();
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
    expect(statSync(await download.path()).size).toBeGreaterThan(1000);
  });
});

test.describe('GST & Admin reports', () => {
  test('GST Credit Note Report generates and downloads Excel', async ({ page }) => {
    const rp = new ReportPage(page);
    await rp.open('gst-credit-note-report');
    await expect(rp.excel).toBeHidden();

    await rp.afterResponse('GET', '/reports/gst-credit-note-report', () => rp.generate.click());
    await expect(rp.excel).toBeVisible();
    await expect(rp.print).toBeVisible();

    const download = await rp.downloadExcel();
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
    expect(statSync(await download.path()).size).toBeGreaterThan(1000);
  });

  test('GSTR-1 Report generates summary and downloads Excel and JSON', async ({ page }) => {
    const rp = new ReportPage(page);
    await rp.open('gstr1-report');
    await expect(rp.excel).toBeHidden();
    await expect(rp.json).toBeHidden();

    await rp.afterResponse('GET', '/reports/gstr1', () => rp.generate.click());
    await expect(page.getByText('Taxable Value').first()).toBeVisible();
    await expect(rp.excel).toBeVisible();
    await expect(rp.json).toBeVisible();
    await expect(rp.print).toBeVisible();

    const xlsx = await rp.downloadExcel();
    expect(xlsx.suggestedFilename()).toMatch(/\.xlsx$/);
    expect(statSync(await xlsx.path()).size).toBeGreaterThan(1000);

    const json = await rp.downloadJson();
    expect(json.suggestedFilename()).toMatch(/\.json$/);
    expect(statSync(await json.path()).size).toBeGreaterThan(100);
  });

  test('GSTR-3B Report generates summary and downloads Excel and PDF', async ({ page }) => {
    const rp = new ReportPage(page);
    await rp.open('gstr3b-report');
    await expect(rp.excel).toBeHidden();
    await expect(rp.pdf).toBeHidden();

    await rp.afterResponse('GET', '/reports/gstr3b', () => rp.generate.click());
    await expect(rp.excel).toBeVisible();
    await expect(rp.pdf).toBeVisible();
    await expect(rp.print).toBeVisible();

    const xlsx = await rp.downloadExcel();
    expect(xlsx.suggestedFilename()).toMatch(/\.xlsx$/);
    expect(statSync(await xlsx.path()).size).toBeGreaterThan(1000);

    const pdf = await rp.downloadPdf();
    expect(pdf.suggestedFilename()).toMatch(/\.pdf$/);
    expect(statSync(await pdf.path()).size).toBeGreaterThan(1000);
  });

  test('ITC Reconciliation loads records and exposes Import, Run Match, and Excel', async ({ page }) => {
    const rp = new ReportPage(page);
    await rp.open('itc-reconciliation', rp.loadBtn);

    await rp.afterResponse('GET', '/itc-reconciliation', () => rp.loadBtn.click());
    await expect(page.getByRole('button', { name: 'Import GSTR-2B' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run Match' })).toBeVisible();
    await expect(rp.excel).toBeVisible();

    if (await rp.excel.isEnabled()) {
      const xlsx = await rp.downloadExcel();
      expect(xlsx.suggestedFilename()).toMatch(/\.xlsx$/);
      expect(statSync(await xlsx.path()).size).toBeGreaterThan(1000);
    }
  });

  test('API Usage Report generates usage summary and downloads Excel', async ({ page }) => {
    const rp = new ReportPage(page);
    await rp.open('api-usage');
    await expect(rp.excel).toBeHidden();

    await rp.afterResponse('GET', '/reports/api-usage', () => rp.generate.click());
    await expect(rp.excel).toBeVisible();
    await expect(rp.print).toBeVisible();

    const xlsx = await rp.downloadExcel();
    expect(xlsx.suggestedFilename()).toMatch(/\.xlsx$/);
    expect(statSync(await xlsx.path()).size).toBeGreaterThan(1000);
  });
});
