import { expect, test } from '../../fixtures';
import { ReceiptPage } from '../../pages/receipt.page';

import {
  createApprovedSalesDebitNote,
  createCustomer,
  createSalesInvoice,
  pendingItem,
  uniqueMobile,
} from './arrange';

test.setTimeout(120_000);

// Needs the API with sales debit notes payable by receipts (ecommerce-api PR #552) and the UI that
// lists them (ecommerce-bolt PR #258); against older builds the pending list has no debit note row.
test.describe('Receipt against a sales debit note', () => {
  test('pays an approved debit note in full from the receipt screen', async ({ page, api, uid }) => {
    const customer = await createCustomer(api, uid('E2E Cust'), uniqueMobile());
    const invoice = await createSalesInvoice(api, customer);
    const note = await createApprovedSalesDebitNote(api, customer, uid('Extra freight'));
    const pending = await pendingItem(api, customer.id, note.id);
    expect(pending, 'API lists the approved debit note as payable').toMatchObject({
      payableType: 'DEBIT_NOTE',
      documentType: 'DN',
      invoiceNumber: note.noteNumber,
    });
    const due = Number(pending.amountDue);
    expect(due).toBeGreaterThan(0);

    const rp = new ReceiptPage(page);
    await rp.gotoNew();
    await rp.pickCustomer(customer.name);

    // The debit note sits next to the invoice, marked with a badge; the invoice has none.
    await expect(rp.invoiceRow(invoice.invoiceNumber)).toBeVisible();
    await expect(rp.invoiceRow(invoice.invoiceNumber).getByText('Debit note')).toHaveCount(0);
    const noteRow = rp.invoiceRow(note.noteNumber);
    await expect(noteRow).toBeVisible();
    await expect(noteRow.getByText('Debit note')).toBeVisible();

    // Pay only the debit note: deselect the invoice if the screen auto-selected it.
    const invoiceBox = rp.invoiceRow(invoice.invoiceNumber).getByRole('checkbox');
    if (await invoiceBox.isChecked()) {
      await rp.invoiceRow(invoice.invoiceNumber).click();
      await expect(invoiceBox).not.toBeChecked();
    }
    await rp.selectInvoice(note.noteNumber);
    await expect(rp.amount).toHaveValue(String(due));
    await rp.fillPayment({ method: 'Cash' });

    const response = await rp.submitReceipt();
    expect(response.status()).toBe(201);
    await expect(rp.successAlert).toContainText('Payment recorded successfully');

    // The request allocated to the note (creditDebitNoteId), not to an invoice.
    const sent = response.request().postDataJSON();
    expect(sent.allocations).toEqual([expect.objectContaining({ creditDebitNoteId: note.id, amount: due })]);
    expect(sent.allocations[0].salesInvoiceId).toBeUndefined();

    const created = await response.json();
    const persisted = await api.get(`/receipt/${created.id}`);
    expect(persisted).toMatchObject({ status: 'ACTIVE', paymentMethod: 'Cash', customerId: customer.id });
    expect(Number(persisted.receiptAmount)).toBe(due);

    // Paid: gone from the pending list; the untouched invoice is still there.
    expect(await pendingItem(api, customer.id, note.id)).toBeUndefined();
    expect(await pendingItem(api, customer.id, invoice.id)).toBeTruthy();

    await rp.gotoNew();
    await rp.pickCustomer(customer.name);
    await expect(rp.invoiceRow(invoice.invoiceNumber)).toBeVisible();
    await expect(rp.invoiceRow(note.noteNumber)).toHaveCount(0);
  });

  test('part-pays a debit note and leaves the balance payable', async ({ page, api, uid }) => {
    const customer = await createCustomer(api, uid('E2E Cust'), uniqueMobile());
    const note = await createApprovedSalesDebitNote(api, customer, uid('Extra freight'));
    const before = await pendingItem(api, customer.id, note.id);
    const due = Number(before.amountDue);
    const part = Math.floor(due / 2);
    expect(part).toBeGreaterThan(0);

    const rp = new ReceiptPage(page);
    await rp.gotoNew();
    await rp.pickCustomer(customer.name);
    await expect(rp.invoiceRow(note.noteNumber).getByText('Debit note')).toBeVisible();
    await rp.selectInvoice(note.noteNumber); // the only pending item, possibly auto-selected
    await rp.fillPayment({ amount: part, method: 'Cash' });

    const response = await rp.submitReceipt();
    expect(response.status()).toBe(201);
    await expect(rp.successAlert).toContainText('Payment recorded successfully');
    expect(response.request().postDataJSON().allocations).toEqual([
      expect.objectContaining({ creditDebitNoteId: note.id, amount: part }),
    ]);

    const after = await pendingItem(api, customer.id, note.id);
    expect(after, 'part-paid note stays payable').toBeTruthy();
    expect(Number(after.amountDue)).toBeCloseTo(due - part, 2);

    await rp.gotoNew();
    await rp.pickCustomer(customer.name);
    await expect(rp.invoiceRow(note.noteNumber)).toBeVisible();
  });
});
