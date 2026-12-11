import { expect, test } from '../../fixtures';
import { AccountingLedgerPage } from '../../pages/accounting-ledger.page';
import { ChequeInstrumentsPage } from '../../pages/cheque-instruments.page';
import { ReceiptPage } from '../../pages/receipt.page';
import { SalesInvoicePage } from '../../pages/sales-invoice.page';
import { SalesOrderPage } from '../../pages/sales-order.page';
import { money } from '../../support/data';
import { activeBank, bankOptionLabel, createCustomer, uniqueMobile } from '../receipts/arrange';

test.setTimeout(180_000);

test.describe('Journey 1: Order-to-Cash, Inventory & Ledgers', () => {
  test('SO -> Sales Invoice -> Inventory -> Customer & Accounting Ledgers -> Partial Cash / Cheque Bounce / Bank Transfer -> Ledgers', async ({
    app,
    page,
    api,
    uid,
  }) => {
    const customer = await createCustomer(api, uid('E2E J1Cust'), uniqueMobile(), '33');

    // Pick an active product with enough stock and rate so invoice > ₹2,000 for partial payments.
    const products = await api.get<any>('/product/list', { page: 1, limit: 50 });
    const qty = 4;
    const product = products.products
      .filter((x: any) => x.isActive && Number(x.saleRate) >= 500 && Number(x.inventory?.stockQuantity ?? 0) >= 50)
      .sort((a: any, b: any) => Number(b.inventory?.stockQuantity ?? 0) - Number(a.inventory?.stockQuantity ?? 0))[0];
    expect(product, 'dev DB needs an active product with saleRate >= 500 and stock >= 50').toBeTruthy();

    const getStock = async () => {
      const invList = await api.get<any[]>('/inventory');
      const item = invList.find((i: any) => i.productId === product.id);
      return Number(item?.stockQuantity ?? 0);
    };

    const stockBefore = await getStock();

    // 1. Create Sales Order through UI and confirm -> Sales Invoice
    const so = new SalesOrderPage(page);
    await so.gotoNew();
    await so.selectCustomer(customer.name);
    await so.addProduct(product.name, qty);
    const createdOrder = await so.saveNew();

    await so.gotoOrder(createdOrder.id);
    await expect(so.statusBadge).toContainText('PENDING');
    await so.confirmButton.click();
    const confirmDialog = page.getByRole('dialog');
    await expect(confirmDialog).toContainText('Are you sure you want to confirm this order');
    const confirmRes = await app.afterResponse('PATCH', '/confirm', () =>
      confirmDialog.getByRole('button', { name: /confirm order/i }).click(),
    );
    expect(confirmRes.ok()).toBeTruthy();
    const confirmed = await confirmRes.json();

    const orderDetail = await api.get<any>(`/order/${createdOrder.id}`);
    expect(orderDetail.status).toBe('INVOICED');
    const invoiceId = (confirmed.salesInvoiceId ?? confirmed.invoiceId ?? confirmed.id) as string;
    expect(invoiceId).toBeTruthy();

    // 2. Verify Sales Invoice UI & API (products, qty, amount)
    const invoiceApi = await api.get<any>(`/sales-invoice/${invoiceId}`);
    const invoiceNumber = invoiceApi.invoiceNumber as string;
    const grandTotal = Number(invoiceApi.grandTotal);
    expect(grandTotal).toBeGreaterThan(1000);

    const si = new SalesInvoicePage(page);
    await si.gotoView(invoiceId);
    await expect(page.locator('main')).toContainText(invoiceNumber);
    await expect(page.locator('main')).toContainText(product.name);
    await expect(page.locator('main')).toContainText(customer.name);

    // 3. Verify Inventory reduced
    await expect.poll(getStock, { timeout: 15_000 }).toBeLessThanOrEqual(stockBefore - qty);

    // 4. Verify Customer Ledger & Accounting Ledger for the Sales Invoice
    const waitForCustomerBalance = (expected: number) =>
      expect
        .poll(
          async () => money(Number((await api.get<any>(`/customer-ledger/customer/${customer.id}/balance`)).balance)),
          { timeout: 30_000 },
        )
        .toBe(money(expected));

    await waitForCustomerBalance(grandTotal);

    await app.goto('/ledger/customer');
    await app.afterResponse('GET', '/customer-ledger', () =>
      page.locator('#ngb-ledger-search-input').fill(invoiceNumber),
    );
    await expect(page.locator('table tbody tr').filter({ hasText: invoiceNumber }).first()).toBeVisible();

    const accounting = new AccountingLedgerPage(page);
    await accounting.open();
    await app.afterResponse('GET', '/accounting-ledger', () =>
      page.getByPlaceholder('Search reference…').fill(invoiceNumber),
    );
    await expect(page.locator('table tbody tr').filter({ hasText: invoiceNumber }).first()).toBeVisible();

    // 5. Partial Cash Receipt (₹500)
    const receipts = new ReceiptPage(page);
    const partialAmount = 500;
    await receipts.gotoNew();
    await receipts.pickCustomer(customer.name);
    await receipts.selectInvoice(invoiceNumber);
    await receipts.fillPayment({ amount: partialAmount, method: 'Cash' });
    const cashRes = await receipts.submitReceipt();
    expect(cashRes.status()).toBe(201);
    const cashReceipt = await cashRes.json();

    const afterCashInv = await api.get<any>(`/sales-invoice/${invoiceId}`);
    expect(afterCashInv.paymentStatus).toBe('PARTIAL_PAID');
    expect(money(Number(afterCashInv.amountDue))).toBe(money(grandTotal - partialAmount));
    await waitForCustomerBalance(grandTotal - partialAmount);

    // Verify cash receipt in Customer Ledger & Accounting Ledger
    await app.goto('/ledger/customer');
    await app.afterResponse('GET', '/customer-ledger', () =>
      page.locator('#ngb-ledger-search-input').fill(cashReceipt.receiptNumber),
    );
    await expect(page.locator('table tbody tr').filter({ hasText: cashReceipt.receiptNumber }).first()).toBeVisible();

    await accounting.open();
    await app.afterResponse('GET', '/accounting-ledger', () =>
      page.getByPlaceholder('Search reference…').fill(cashReceipt.receiptNumber),
    );
    await expect(page.locator('table tbody tr').filter({ hasText: cashReceipt.receiptNumber }).first()).toBeVisible();

    // 6. Cheque Receipt for remainder -> Deposit -> Bounce with customerCharge ₹50
    const remainder = money(grandTotal - partialAmount);
    const chequeRef = uid('J1CHQ');
    await receipts.gotoNew();
    await receipts.pickCustomer(customer.name);
    await receipts.selectInvoice(invoiceNumber);
    await receipts.fillPayment({ method: 'Cheque', reference: chequeRef });
    const chqRes = await receipts.submitReceipt();
    expect(chqRes.status()).toBe(201);
    await waitForCustomerBalance(0);

    const bank = await activeBank(api);
    const bankLabel = `${bank.bankName} — ${bank.accountNumber}`;
    const cheques = new ChequeInstrumentsPage(page);
    await cheques.gotoList();
    await cheques.searchFor(chequeRef);
    expect((await cheques.deposit(chequeRef, bankLabel)).status()).toBe(200);

    await cheques.showStatus('Deposited');
    await expect(cheques.chequeRow(chequeRef)).toBeVisible();
    const customerCharge = 50;
    expect((await cheques.returnCheque(chequeRef, { reason: 'Insufficient funds', customerCharge })).status()).toBe(200);

    // After bounce: invoice owes remainder again, customer balance = remainder + customerCharge
    await waitForCustomerBalance(remainder + customerCharge);

    // 7. Settle remaining invoice via Bank Transfer
    const bankRef = uid('J1NEFT');
    await receipts.gotoNew();
    await receipts.pickCustomer(customer.name);
    await receipts.selectInvoice(invoiceNumber);
    await receipts.fillPayment({ method: 'Bank Transfer', reference: bankRef, bank: bankOptionLabel(bank) });
    const bankRes = await receipts.submitReceipt();
    expect(bankRes.status()).toBe(201);
    const bankReceipt = await bankRes.json();

    const finalInv = await api.get<any>(`/sales-invoice/${invoiceId}`);
    expect(finalInv.paymentStatus).toBe('PAID');
    expect(Number(finalInv.amountDue)).toBe(0);

    // Final check: Customer Ledger balance = customerCharge (₹50) & Accounting Ledger shows Bank Transfer receipt
    await waitForCustomerBalance(customerCharge);
    await accounting.open();
    await app.afterResponse('GET', '/accounting-ledger', () =>
      page.getByPlaceholder('Search reference…').fill(bankReceipt.receiptNumber),
    );
    await expect(page.locator('table tbody tr').filter({ hasText: bankReceipt.receiptNumber }).first()).toBeVisible();
  });
});
