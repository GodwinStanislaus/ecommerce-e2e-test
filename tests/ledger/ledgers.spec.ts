import { expect, test } from '../../fixtures';

test.describe('Customer & Supplier Ledgers', () => {
  test('customer ledger list and statement load', async ({ app, page }) => {
    await app.goto('/ledger/customer');
    await expect(page.locator('input[placeholder*="Search" i], input[type="search"]').first()).toBeVisible();

    await app.goto('/ledger/customer/statement');
    await expect(page).toHaveURL(/\/ledger\/customer\/statement$/);
  });

  test('supplier ledger list and statement load', async ({ app, page }) => {
    await app.goto('/ledger/supplier');
    await expect(page.locator('input[placeholder*="Search" i], input[type="search"]').first()).toBeVisible();

    await app.goto('/ledger/supplier/statement');
    await expect(page).toHaveURL(/\/ledger\/supplier\/statement$/);
  });
});
