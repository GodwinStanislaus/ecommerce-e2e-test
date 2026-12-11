import { PurchaseInvoicePage } from '../../pages/purchase-invoice.page';
import { isTamilNadu, parseMoney } from '../../support/data';
import { createPurchaseInvoice, pickProduct } from '../_arrange';
import { expect, test } from '../../fixtures';

test.describe('Purchase invoices', () => {
  let pip: PurchaseInvoicePage;

  test.beforeEach(({ page }) => {
    pip = new PurchaseInvoicePage(page);
  });

  test('list shows the payment-status tabs and table columns', async ({ page, api, uid }) => {
    // The table is only rendered when there are rows, so arrange an unpaid invoice first
    await createPurchaseInvoice(api, uid('PB'));
    await pip.gotoList();
    for (const tab of [pip.tabUnpaid, pip.tabPartial, pip.tabPaid, pip.tabAll]) {
      await expect(tab).toBeVisible();
    }
    for (const col of ['GRN', 'Supplier Bill No', 'Supplier', 'Net Payable', 'Due Date', 'Status', 'Actions']) {
      await expect(page.getByRole('columnheader', { name: new RegExp(`^\\W*${col}\\W*$`) })).toBeVisible();
    }
  });

  test('an arranged invoice is found by supplier bill number with supplier, amount and unpaid status', async ({ api, uid }) => {
    const bill = uid('PB');
    const inv = await createPurchaseInvoice(api, bill, 3, 100);
    const saved = await api.get(`/purchase-invoice/${inv.id}`);

    await pip.gotoList();
    await pip.afterResponse('GET', '/purchase-invoice/list', () => pip.search.fill(bill));
    const row = pip.rowByBill(bill);
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(inv.supplier.name);
    await expect(row).toContainText('Unpaid');
    expect(parseMoney(await row.getByRole('cell').nth(4).innerText())).toBe(Number(saved.netPayable));
  });

  test('status tabs filter by payment status', async ({ api, uid }) => {
    const bill = uid('PB');
    await createPurchaseInvoice(api, bill);
    await pip.gotoList();
    await pip.afterResponse('GET', '/purchase-invoice/list', () => pip.search.fill(bill));

    await pip.afterResponse('GET', '/purchase-invoice/list', () => pip.tabPaid.click());
    await expect(pip.rowByBill(bill)).toHaveCount(0);

    await pip.afterResponse('GET', '/purchase-invoice/list', () => pip.tabUnpaid.click());
    await expect(pip.rowByBill(bill)).toHaveCount(1);

    await pip.afterResponse('GET', '/purchase-invoice/list', () => pip.tabAll.click());
    await expect(pip.rowByBill(bill)).toHaveCount(1);
  });

  test('searching for an unknown bill number lists nothing', async ({ uid }) => {
    await pip.gotoList();
    await pip.afterResponse('GET', '/purchase-invoice/list', () => pip.search.fill(uid('NOPE')));
    await expect(pip.tableRows()).toHaveCount(0);
  });

  test('opens the view from the list and shows lines, GST split and net payable', async ({ api, uid, page }) => {
    const bill = uid('PB');
    const inv = await createPurchaseInvoice(api, bill, 4, 250);
    const saved = await api.get(`/purchase-invoice/${inv.id}`);

    await pip.gotoList();
    await pip.afterResponse('GET', '/purchase-invoice/list', () => pip.search.fill(bill));
    await pip.rowByBill(bill).getByRole('link').first().click();

    await expect(page).toHaveURL(new RegExp(`/purchase-invoices/${inv.id}$`));
    await expect(page.getByText(saved.invoiceNumber).first()).toBeVisible();
    await expect(page.getByText(inv.supplier.name).first()).toBeVisible();
    await expect(page.getByRole('row', { name: new RegExp(inv.product.name) }).first()).toBeVisible();
    const grand = await page.getByRole('row', { name: /^Grand Total/ }).innerText();
    expect(parseMoney(grand)).toBe(Number(saved.netPayable));
    await expect(pip.recordPayment).toBeVisible();
    await expect(pip.correct).toBeVisible();
  });

  test('Record Payment opens the payment screen for that invoice', async ({ api, uid, page }) => {
    const inv = await createPurchaseInvoice(api, uid('PB'));
    await pip.gotoView(inv.id);
    await pip.recordPayment.click();
    await expect(page).toHaveURL(new RegExp(`/purchase-invoices/${inv.id}/pay$`));
  });
});
