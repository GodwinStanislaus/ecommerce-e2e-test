import { expect, test } from '../../fixtures';
import { PurchasePaymentPage } from '../../pages/purchase-payment.page';
import { createSupplierWithBillAndNote, inr } from '../credit-debit-notes/arrange';

// The bill has to reach the supplier ledger first, which can take longer than the default timeout.
test.setTimeout(150_000);

test.describe('Supplier payment screen: open purchase debit notes as credits', () => {
  test('lists a debit note with no bill above the bills, with the net of credits once a bill is selected', async ({ page, api, uid }) => {
    const { supplier, bill, note } = await createSupplierWithBillAndNote(api, uid);
    const pay = new PurchasePaymentPage(page);
    await pay.gotoNew();
    await pay.pickSupplier(supplier.name);

    const credits = page.locator('app-form-section').filter({ hasText: 'Open Debit Notes (credits)' });
    await expect(credits).toBeVisible();
    await expect(credits.getByText(`−₹${inr(note.open)}`)).toBeVisible();

    const noteRow = credits.getByRole('row').filter({ hasText: note.noteNumber });
    await expect(noteRow.getByRole('link', { name: note.noteNumber })).toBeVisible();
    await expect(noteRow).toContainText('No bill');
    await expect(noteRow).toContainText(`−${inr(note.open)}`);

    // The credit sits above the bills it reduces.
    const creditsBox = await credits.boundingBox();
    const billBox = await pay.invoiceRow(bill.invoiceNumber).boundingBox();
    expect(creditsBox && billBox && creditsBox.y < billBox.y, 'credits are listed above the bills').toBeTruthy();

    await pay.selectInvoice(bill.invoiceNumber);
    await expect(credits).toContainText(
      `Selected bills due ₹${inr(bill.amountDue)} − credits ₹${inr(note.open)}`,
    );
    await expect(credits).toContainText(`Net of credits ₹${inr(bill.amountDue - note.open)}`);
  });

  test('the debit note link opens the note', async ({ page, api, uid }) => {
    const { supplier, bill, note } = await createSupplierWithBillAndNote(api, uid);
    const pay = new PurchasePaymentPage(page);
    await pay.gotoNew();
    await pay.pickSupplier(supplier.name);
    await expect(pay.invoiceRow(bill.invoiceNumber)).toBeVisible();
    await page.getByRole('link', { name: note.noteNumber }).click();
    await expect(page).toHaveURL(new RegExp(`/credit-debit-notes/${note.id}/view$`));
  });
});
