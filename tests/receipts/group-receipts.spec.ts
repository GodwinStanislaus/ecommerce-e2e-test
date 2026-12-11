import { expect, test } from '../../fixtures';

test.describe('Group Receipts', () => {
  test('loads list with type and status filters', async ({ app, page }) => {
    const res = await app.afterResponse('GET', '/group-receipts', () => app.goto('/group-receipts'));
    expect(res.ok()).toBe(true);

    await expect(page.locator('#typeFilter')).toBeVisible();
    await expect(page.locator('#statusFilter')).toBeVisible();

    await page.locator('#typeFilter').selectOption('BATCH');
    await page.locator('#statusFilter').selectOption('ACTIVE');
    await expect(page.locator('#typeFilter')).toHaveValue('BATCH');
    await expect(page.locator('#statusFilter')).toHaveValue('ACTIVE');
  });

  test('navigates to create group receipt and trip receipt forms', async ({ app, page }) => {
    await app.goto('/group-receipts/create');
    await expect(page).toHaveURL(/\/group-receipts\/create$/);

    await app.goto('/group-receipts/trip/new');
    await expect(page).toHaveURL(/\/group-receipts\/trip\/new$/);
  });
});
