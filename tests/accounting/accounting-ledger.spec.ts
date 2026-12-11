import { AccountingLedgerPage } from '../../pages/accounting-ledger.page';
import { expect, test } from '../../fixtures';

test.describe('Accounting ledger list', () => {
  test('reference-type filter offers Customer Refund', async ({ page }) => {
    const ledger = new AccountingLedgerPage(page);
    await ledger.open();

    await expect(ledger.referenceType.getByRole('option', { name: 'Customer Refund' })).toHaveCount(1);
    await expect(ledger.referenceType.locator('option[value="CUSTOMER_REFUND"]')).toHaveText('Customer Refund');
    await ledger.referenceType.selectOption('CUSTOMER_REFUND');
    await expect(ledger.referenceType).toHaveValue('CUSTOMER_REFUND');
  });
});
