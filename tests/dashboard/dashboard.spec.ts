import { expect, test } from '../../fixtures';

test.describe('Dashboard', () => {
  test('loads greeting banner, refreshes, and switches to v2', async ({ app, page }) => {
    await app.goto('/dashboard');

    await expect(page.locator('.greeting-title')).toBeVisible();
    await app.button(/Refresh/i).click();
    await expect(page.locator('.greeting-title')).toBeVisible();

    await page.getByRole('link', { name: /Try v2/i }).click();
    await expect(page).toHaveURL(/\/dashboard-v2$/);
    await expect(page.getByRole('heading', { name: /Executive Overview/ })).toBeVisible();
  });

  test('dashboard-v2 switches tabs and returns to classic dashboard', async ({ app, page }) => {
    await app.goto('/dashboard-v2');

    await expect(page.getByRole('heading', { name: /Executive Overview/ })).toBeVisible();
    const tabs = page.locator('.v2-tab');
    const count = await tabs.count();
    expect(count).toBeGreaterThan(1);

    await tabs.nth(1).click();
    await expect(tabs.nth(1)).toHaveClass(/v2-tab-active/);

    await page.getByRole('link', { name: /Classic/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test('sidebar Dashboard link opens /dashboard instead of redirecting to /sales-orders', async ({ app, page }) => {
    await app.goto('/sales-orders');
    await page.getByRole('link', { name: /^Dashboard$/i }).first().click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.locator('.greeting-title')).toBeVisible();
  });
});
