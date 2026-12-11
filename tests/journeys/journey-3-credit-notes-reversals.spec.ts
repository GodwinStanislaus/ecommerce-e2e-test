import { expect, test } from '../../fixtures';
import { AccountingLedgerPage } from '../../pages/accounting-ledger.page';
import { CreditDebitNotePage } from '../../pages/credit-debit-note.page';
import { money } from '../../support/data';
import { createCustomer, createSalesInvoice, uniqueMobile, waitForInvoicePosted } from '../receipts/arrange';

test.setTimeout(150_000);

test.describe('Journey 3: Credit Notes (Goods Return, Price Correction, Weight Shortage) & Ledger/Inventory Reversals', () => {
  test.describe.configure({ mode: 'serial' });

  async function arrangeFreshCustomerInvoice(api: Parameters<typeof createCustomer>[0], uid: (p: string) => string) {
    const customer = await createCustomer(api, uid('E2E J3Cust'), uniqueMobile(), '33');
    const inv = await createSalesInvoice(api, customer, 3);
    await waitForInvoicePosted(api, inv.id);
    const forNote = await api.get<any>(`/sales-invoice/${inv.id}/for-note`);
    const item = forNote.items[0];
    return {
      customer,
      inv,
      productId: item.productId as string,
      productName: item.productName as string,
      qty: Number(item.originalBilledQty),
    };
  }

  async function verifyLedgersAfterCreditNote(
    app: any,
    page: import('@playwright/test').Page,
    api: Parameters<typeof createCustomer>[0],
    customerId: string,
    expectedBalance: number,
    noteNumber: string,
  ) {
    await expect
      .poll(
        async () => money(Number((await api.get<any>(`/customer-ledger/customer/${customerId}/balance`)).balance)),
        { timeout: 30_000 },
      )
      .toBe(money(expectedBalance));

    await app.goto('/ledger/customer');
    await app.afterResponse('GET', '/customer-ledger', () =>
      page.locator('#ngb-ledger-search-input').fill(noteNumber),
    );
    await expect(page.locator('table tbody tr').filter({ hasText: noteNumber }).first()).toBeVisible();

    const accounting = new AccountingLedgerPage(page);
    await accounting.open();
    await app.afterResponse('GET', '/accounting-ledger', () =>
      page.getByPlaceholder('Search reference…').fill(noteNumber),
    );
    await expect(page.locator('table tbody tr').filter({ hasText: noteNumber }).first()).toBeVisible();
  }

  async function getProductStock(api: Parameters<typeof createCustomer>[0], productId: string): Promise<number> {
    const invList = await api.get<any[]>('/inventory');
    const item = invList.find((i: any) => i.productId === productId);
    return Number(item?.stockQuantity ?? 0);
  }

  test('GOODS_RETURN credit note updates Customer & Accounting ledgers', async ({
    app,
    page,
    api,
    uid,
  }) => {
    const { customer, inv, productName } = await arrangeFreshCustomerInvoice(api, uid);

    const cdn = new CreditDebitNotePage(page);
    await cdn.gotoCreate();
    await cdn.pickInvoice(inv.invoiceNumber);
    await cdn.reason.selectOption({ label: 'Customer Return' });
    await cdn.returnType('Goods Return').click();
    await cdn.description.fill(uid('j3-goods-return'));

    const row = page.getByRole('row', { name: new RegExp(productName) });
    await row.getByRole('checkbox').check();

    const createRes = await cdn.afterResponse('POST', '/credit-debit-notes/credit', () => cdn.createNote.click());
    expect(createRes.status()).toBe(201);
    const note = await createRes.json();

    await cdn.gotoView(note.id);
    await cdn.afterResponse('PATCH', `/credit-debit-notes/${note.id}/approve`, () => cdn.approve.click());
    await expect(cdn.approve).toHaveCount(0);

    const saved = await api.get<any>(`/credit-debit-notes/${note.id}`);
    expect(saved.returnType).toBe('GOODS_RETURN');
    expect(saved.status).not.toBe('DRAFT');

    await verifyLedgersAfterCreditNote(app, page, api, customer.id, inv.grandTotal - Number(saved.grandTotal), saved.noteNumber);
  });

  test('GOODS_RETURN credit note restores inventory on approval', async ({
    page,
    api,
    uid,
  }) => {
    test.fail(
      true,
      'BUG: ecommerce-api credit-debit-notes.service.ts gates isGoodsReturn on isPurchaseContext, so sales GOODS_RETURN approval skips processInventoryReturns',
    );
    const { inv, productId, productName, qty } = await arrangeFreshCustomerInvoice(api, uid);
    const stockBeforeApproval = await getProductStock(api, productId);

    const cdn = new CreditDebitNotePage(page);
    await cdn.gotoCreate();
    await cdn.pickInvoice(inv.invoiceNumber);
    await cdn.reason.selectOption({ label: 'Customer Return' });
    await cdn.returnType('Goods Return').click();
    await cdn.description.fill(uid('j3-goods-restock'));

    const row = page.getByRole('row', { name: new RegExp(productName) });
    await row.getByRole('checkbox').check();

    const createRes = await cdn.afterResponse('POST', '/credit-debit-notes/credit', () => cdn.createNote.click());
    expect(createRes.status()).toBe(201);
    const note = await createRes.json();

    await cdn.gotoView(note.id);
    await cdn.afterResponse('PATCH', `/credit-debit-notes/${note.id}/approve`, () => cdn.approve.click());
    await expect(cdn.approve).toHaveCount(0);

    await expect
      .poll(() => getProductStock(api, productId), { timeout: 10_000 })
      .toBeGreaterThanOrEqual(stockBeforeApproval + qty);
  });

  test('PRICE_CORRECTION credit note leaves inventory intact and updates Customer & Accounting ledgers', async ({
    app,
    page,
    api,
    uid,
  }) => {
    const { customer, inv, productId, productName } = await arrangeFreshCustomerInvoice(api, uid);
    const stockBeforeApproval = await getProductStock(api, productId);

    const cdn = new CreditDebitNotePage(page);
    await cdn.gotoCreate();
    await cdn.pickInvoice(inv.invoiceNumber);
    await cdn.reason.selectOption({ label: 'Overcharge' });
    await cdn.returnType('Price Correction').click();
    await cdn.description.fill(uid('j3-price-corr'));

    const row = page.getByRole('row', { name: new RegExp(productName) });
    const rateInput = row.locator('input[data-corrected-rate-input]');
    await expect(rateInput).toBeVisible();
    const currentRate = Number(await rateInput.inputValue());
    await rateInput.fill(String(Number((currentRate * 0.9).toFixed(2))));
    await rateInput.blur();

    const createRes = await cdn.afterResponse('POST', '/credit-debit-notes/credit', () => cdn.createNote.click());
    expect(createRes.status()).toBe(201);
    const note = await createRes.json();

    await cdn.gotoView(note.id);
    await cdn.afterResponse('PATCH', `/credit-debit-notes/${note.id}/approve`, () => cdn.approve.click());
    await expect(cdn.approve).toHaveCount(0);

    const saved = await api.get<any>(`/credit-debit-notes/${note.id}`);
    expect(saved.returnType).toBe('PRICE_CORRECTION');
    expect(saved.status).not.toBe('DRAFT');

    // Stock should NOT be restored for price correction
    expect(await getProductStock(api, productId)).toBeLessThanOrEqual(stockBeforeApproval);

    await verifyLedgersAfterCreditNote(app, page, api, customer.id, inv.grandTotal - Number(saved.grandTotal), saved.noteNumber);
  });

  test('WEIGHT_SHORTAGE credit note leaves inventory intact and updates Customer & Accounting ledgers', async ({
    app,
    page,
    api,
    uid,
  }) => {
    const { customer, inv, productId, productName } = await arrangeFreshCustomerInvoice(api, uid);
    const stockBeforeApproval = await getProductStock(api, productId);

    const cdn = new CreditDebitNotePage(page);
    await cdn.gotoCreate();
    await cdn.pickInvoice(inv.invoiceNumber);
    await cdn.reason.selectOption({ index: 1 });
    await cdn.returnType('Weight Shortage').click();
    await cdn.description.fill(uid('j3-weight-short'));

    const row = page.getByRole('row', { name: new RegExp(productName) });
    const shortageInput = row.getByRole('spinbutton').first();
    await shortageInput.fill('2');
    await shortageInput.blur();

    const createRes = await cdn.afterResponse('POST', '/credit-debit-notes/credit', () => cdn.createNote.click());
    expect(createRes.status()).toBe(201);
    const note = await createRes.json();

    await cdn.gotoView(note.id);
    await cdn.afterResponse('PATCH', `/credit-debit-notes/${note.id}/approve`, () => cdn.approve.click());
    await expect(cdn.approve).toHaveCount(0);

    const saved = await api.get<any>(`/credit-debit-notes/${note.id}`);
    expect(saved.returnType).toBe('WEIGHT_SHORTAGE');
    expect(saved.status).not.toBe('DRAFT');

    // Stock should NOT be restored for weight shortage
    expect(await getProductStock(api, productId)).toBeLessThanOrEqual(stockBeforeApproval);

    await verifyLedgersAfterCreditNote(app, page, api, customer.id, inv.grandTotal - Number(saved.grandTotal), saved.noteNumber);
  });
});
