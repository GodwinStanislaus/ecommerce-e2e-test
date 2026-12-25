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

  test('add product form uses GST dropdown and validates positive net rate and weight', async ({ app, page }) => {
    await app.goto('/products/new');

    const gstSelect = page.locator('select#gstRatePercentage');
    await expect(gstSelect).toBeVisible();
    const optionTexts = await gstSelect.locator('option').allInnerTexts();
    expect(optionTexts).toEqual(expect.arrayContaining(['0% (Exempt)', '5%', '12%', '18%', '28%']));

    let posted = false;
    page.on('request', (r) => {
      if (r.method() === 'POST' && /\/product$/.test(r.url())) {
        posted = true;
      }
    });

    const netRateInput = page.locator('#netRate');
    await netRateInput.fill('-10');
    await netRateInput.blur();
    await expect(page.getByText('Must be greater than 0')).toBeVisible();

    const weightInput = page.locator('#weightKg');
    await weightInput.fill('0');
    await weightInput.blur();

    await app.button(/Save|Create Product/i).click();
    await expect(page).toHaveURL(/\/products\/new$/);
    expect(posted).toBe(false);
  });
});
