import { expect, test } from '../../fixtures';

test.describe('Parties: Customers & Suppliers', () => {
  test('customers list and new customer form load', async ({ app, page }) => {
    await app.goto('/customers');
    await expect(page.locator('input[placeholder*="Search" i]').first()).toBeVisible();

    await app.goto('/customers/new');
    await expect(page).toHaveURL(/\/customers\/new$/);
    await expect(page.locator('form')).toBeVisible();
  });

  test('suppliers list and new supplier form load', async ({ app, page }) => {
    await app.goto('/suppliers');
    await expect(page.locator('input[placeholder*="Search" i]').first()).toBeVisible();

    await app.goto('/suppliers/new');
    await expect(page).toHaveURL(/\/suppliers\/new$/);
    await expect(page.locator('form')).toBeVisible();
  });
});
