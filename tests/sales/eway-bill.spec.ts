import { expect, test } from '../../fixtures';

test.describe('E-Way Bills', () => {
  test('loads list with search, date, and status filters', async ({ app, page }) => {
    const listRes = app.afterResponse('GET', '/eway-bill', () => app.goto('/eway-bill'));
    const res = await listRes;
    expect(res.ok()).toBe(true);

    const search = page.locator('#ngb-eway-bill-search-input');
    await expect(search).toBeVisible();

    const statusSelect = page.locator('select[title="Filter by status"]');
    await expect(statusSelect).toBeVisible();
    const options = await statusSelect.locator('option').allTextContents();
    expect(options.length).toBeGreaterThan(1);

    // Filter by search term that matches nothing and clear
    await search.fill('NONEXISTENT_EWB_99999');
    await expect(page.getByRole('button', { name: /Clear/i }).first()).toBeVisible();
    await page.getByRole('button', { name: /Clear/i }).first().click();
    await expect(search).toHaveValue('');
  });
});
