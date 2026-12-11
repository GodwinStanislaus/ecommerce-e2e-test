import { expect, test } from '../../fixtures';

test.describe('Trips', () => {
  test('loads list, switches status tabs, and searches', async ({ app, page }) => {
    await app.goto('/trips');

    await expect(page.locator('#ngb-trip-search-input')).toBeVisible();
    await expect(page.getByRole('link', { name: /Create Trip/i })).toBeVisible();

    for (const tabName of ['Loading', 'In Transit', 'Completed', 'All Trips']) {
      const tab = page.getByRole('button', { name: tabName });
      await tab.click();
      await expect(tab).toHaveClass(/active/);
    }
  });

  test('create trip form validates required fields', async ({ app, page }) => {
    await app.goto('/trips/new');

    await expect(page.locator('#tripDate')).toBeVisible();
    await expect(page.locator('#driverId')).toBeVisible();
    await expect(page.locator('#truckId')).toBeVisible();

    await expect(app.button(/Create Trip|Save/i)).toBeDisabled();

    await page.locator('#driverId').focus();
    await page.locator('#driverId').blur();
    await expect(page.getByText('Driver is required')).toBeVisible();
  });
});
