import { expect, test } from '../../fixtures';

test.describe('Users management', () => {
  test('loads users list and opens new user form', async ({ app, page }) => {
    await app.goto('/users');
    await expect(page.locator('table').first()).toBeVisible();

    await app.goto('/users/new');
    await expect(page).toHaveURL(/\/users\/new$/);
    await expect(page.locator('form')).toBeVisible();
  });
});
