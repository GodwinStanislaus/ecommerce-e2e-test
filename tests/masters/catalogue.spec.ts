import { expect, test } from '../../fixtures';

test.describe('Catalogue: Products, Categories, Sub-Categories & Promotions', () => {
  test('products list, new product, bulk import, and price history load', async ({ app, page }) => {
    await app.goto('/products');
    await expect(page.locator('input[placeholder*="Search" i]').first()).toBeVisible();

    await app.goto('/products/new');
    await expect(page).toHaveURL(/\/products\/new$/);
    await expect(page.locator('form')).toBeVisible();

    await app.goto('/products/bulk-import');
    await expect(page).toHaveURL(/\/products\/bulk-import$/);

    await app.goto('/products/price-history');
    await expect(page).toHaveURL(/\/products\/price-history$/);
  });

  test('categories and sub-categories load', async ({ app, page }) => {
    await app.goto('/categories');
    await expect(page.locator('table, .card').first()).toBeVisible();

    await app.goto('/sub-categories');
    await expect(page.locator('table, .card').first()).toBeVisible();
  });

  test('promotions list and new promotion form load', async ({ app, page }) => {
    await app.goto('/promotions');
    await expect(page.locator('table, .card').first()).toBeVisible();

    await app.goto('/promotions/new');
    await expect(page).toHaveURL(/\/promotions\/new$/);
    await expect(page.locator('form')).toBeVisible();
  });
});
