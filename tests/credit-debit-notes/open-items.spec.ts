import { expect, test } from '../../fixtures';
import { createCustomer, createSalesInvoice, uniqueMobile, waitForInvoicePosted, createApprovedSalesDebitNote } from '../receipts/arrange';
import { createOpenSalesCreditNote, createSupplierWithBillAndNote, inr, ledgerBalance } from './arrange';

// Arranging posts to the ledger asynchronously, which can take longer than the default timeout.
test.setTimeout(150_000);

/** The footer figure of the Open Items table ("We owe supplier ₹944.00"). */
async function footerAmount(footer: import('@playwright/test').Locator): Promise<number> {
  const text = (await footer.textContent()) ?? '';
  const m = /(-?[\d,]+\.\d{2})\s*$/.exec(text.replace(/\s+/g, ' ').trim());
  return m ? Number(m[1]!.replace(/,/g, '')) : Number.NaN;
}

test.describe('Open Items tab: net balance matches the ledger', () => {
  test('supplier: a bill and a debit note with no bill', async ({ page, api, uid }) => {
    const { supplier, bill, note } = await createSupplierWithBillAndNote(api, uid);

    await page.goto(`/suppliers/${supplier.id}`);
    await page.getByRole('tab', { name: 'Open Items' }).click();

    const billRow = page.getByRole('row').filter({ hasText: bill.invoiceNumber });
    const noteRow = page.getByRole('row').filter({ hasText: note.noteNumber });
    await expect(billRow).toContainText('Bill');
    await expect(noteRow).toContainText('Debit note');
    await expect(noteRow).toContainText('Credit');
    await expect(noteRow).toContainText(`−${inr(note.open)}`);

    const expected = bill.amountDue - note.open;
    const footer = page.getByRole('row').filter({ hasText: 'We owe supplier' });
    await expect(footer).toContainText(`₹${inr(expected)}`);

    // Ledger posting is asynchronous: wait for it, then the two must agree.
    await expect.poll(() => ledgerBalance(api, 'SUPPLIER', supplier.id), { timeout: 60_000 }).toBeCloseTo(await footerAmount(footer), 2);
  });

  test('customer: an unpaid invoice and an approved sales debit note', async ({ page, api, uid }) => {
    const customer = await createCustomer(api, uid('E2E OI Cust'), uniqueMobile());
    const invoice = await createSalesInvoice(api, customer);
    await waitForInvoicePosted(api, invoice.id);
    const debit = await createApprovedSalesDebitNote(api, customer, uid('sdn'));

    await page.goto(`/customers/${customer.id}`);
    await page.getByRole('tab', { name: 'Open Items' }).click();

    await expect(page.getByRole('row').filter({ hasText: invoice.invoiceNumber })).toContainText('Invoice');
    await expect(page.getByRole('row').filter({ hasText: debit.noteNumber })).toContainText('Debit note');

    const footer = page.getByRole('row').filter({ hasText: 'Customer owes us' });
    await expect(footer).toContainText(`₹${inr(invoice.amountDue + debit.grandTotal)}`);
    await expect.poll(() => ledgerBalance(api, 'CUSTOMER', customer.id), { timeout: 60_000 }).toBeCloseTo(await footerAmount(footer), 2);
  });

  test('customer: an open sales credit note shows as a credit and the balance matches the ledger', async ({ page, api, uid }) => {
    const { customer, note } = await createOpenSalesCreditNote(api, uid);

    await page.goto(`/customers/${customer.id}`);
    await page.getByRole('tab', { name: 'Open Items' }).click();

    const noteRow = page.getByRole('row').filter({ hasText: note.noteNumber });
    await expect(noteRow).toContainText('Credit note');
    await expect(noteRow).toContainText('Credit');
    await expect(noteRow).toContainText(`−${inr(note.open)}`);

    const footer = page.getByRole('row').filter({ hasText: 'Customer owes us' });
    await expect(footer).toContainText(`₹${inr(-note.open)}`);
    await expect.poll(() => ledgerBalance(api, 'CUSTOMER', customer.id), { timeout: 60_000 }).toBeCloseTo(await footerAmount(footer), 2);
  });
});
