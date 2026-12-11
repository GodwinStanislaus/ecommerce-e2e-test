import { expect, test } from '../../fixtures';

test.describe('Fleet & Banks', () => {
  test('drivers list and new driver form load', async ({ app, page }) => {
    await app.goto('/drivers');
    await expect(page.locator('table, .card').first()).toBeVisible();

    await app.goto('/drivers/new');
    await expect(page).toHaveURL(/\/drivers\/new$/);
    await expect(page.locator('form')).toBeVisible();
  });

  test('trucks list and new truck form load', async ({ app, page }) => {
    await app.goto('/trucks');
    await expect(page.locator('table, .card').first()).toBeVisible();

    await app.goto('/trucks/new');
    await expect(page).toHaveURL(/\/trucks\/new$/);
    await expect(page.locator('form')).toBeVisible();
  });

  test('banks screen loads', async ({ app, page }) => {
    await app.goto('/banks');
    await expect(page.locator('table, .card').first()).toBeVisible();
  });
});
