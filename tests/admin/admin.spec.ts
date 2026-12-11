import { expect, test } from '../../fixtures';

test.describe('Admin & Settings', () => {
  test('app settings loads', async ({ app, page }) => {
    await app.goto('/settings');
    await expect(page.locator('form, .card').first()).toBeVisible();
  });

  test('data requests loads', async ({ app, page }) => {
    await app.goto('/data-requests');
    await expect(page.getByRole('heading', { name: 'Data Requests' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pending' })).toBeVisible();
  });

  test('activity logs loads', async ({ app, page }) => {
    await app.goto('/activity-logs');
    await expect(page.locator('table, .card, .alert').first()).toBeVisible();
  });

  test('outbox events loads', async ({ app, page }) => {
    await app.goto('/admin/outbox');
    await expect(page.locator('table, .card, .alert').first()).toBeVisible();
  });

  test('ledger verify loads', async ({ app, page }) => {
    await app.goto('/admin/ledger-verify');
    await expect(page.locator('table, .card, .alert').first()).toBeVisible();
  });
});
