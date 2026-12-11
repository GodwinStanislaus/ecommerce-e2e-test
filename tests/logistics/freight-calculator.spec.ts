import { expect, test } from '../../fixtures';

test.describe('Freight Calculator', () => {
  test('calculates freight for a product and resets', async ({ app, api, page }) => {
    const res = await api.get<{ products: Array<{ id: string; name: string; isActive?: boolean }> }>(
      '/product/list',
      { page: 1, limit: 20 },
    );
    const product = res.products.find((p) => p.isActive && p.name);
    test.skip(!product, 'No active products available in environment');

    await app.goto('/freight-calculator');
    await expect(page.locator('#freight-calculator-delivery-zone')).toBeVisible();

    const searchInput = page.getByPlaceholder('Search product…').first();
    await searchInput.fill(product!.name.slice(0, 8));

    const firstResult = page.locator('.list-group-item').first();
    await expect(firstResult).toBeVisible();
    await firstResult.click();

    await app.button(/Calculate Freight/i).click();
    await expect(page.getByText(/Freight Estimate|Free Freight/i).first()).toBeVisible();

    await page.locator('button[title="Reset"]').click();
    await expect(page.getByText(/Select products and click/i)).toBeVisible();
  });
});
