import { expect, test } from '../../fixtures';

test.describe('Accounting modules', () => {
  test('journal entries list and create form load', async ({ app, page }) => {
    await app.goto('/accounting/journal');
    await expect(page.locator('table, .card').first()).toBeVisible();

    await app.goto('/accounting/journal/new');
    await expect(page).toHaveURL(/\/accounting\/journal\/new$/);
    await expect(page.locator('form')).toBeVisible();
  });

  test('chart of accounts loads accounts', async ({ app, page }) => {
    const res = await app.afterResponse('GET', '/account-master', () =>
      app.goto('/accounting/chart-of-accounts'),
    );
    expect(res.ok()).toBe(true);
    await expect(page.locator('table, .list-group, .card').first()).toBeVisible();
  });

  test('financial periods loads periods', async ({ app, page }) => {
    const res = await app.afterResponse('GET', '/financial-periods', () =>
      app.goto('/accounting/financial-periods'),
    );
    expect(res.ok()).toBe(true);
    await expect(page.locator('table, .card').first()).toBeVisible();
  });

  test('tally export screen loads', async ({ app, page }) => {
    await app.goto('/accounting/tally-export');
    await expect(page.getByRole('button', { name: /Export|Download/i }).first()).toBeVisible();
  });

  test('accounting policies screen loads', async ({ app, page }) => {
    await app.goto('/accounting/policies');
    await expect(page.locator('form, .card').first()).toBeVisible();
  });
});
