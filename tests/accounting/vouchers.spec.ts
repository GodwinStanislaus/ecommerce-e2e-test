import { expect, test } from '../../fixtures';

test.describe('Vouchers', () => {
  test('loads voucher list with filters and opens create voucher form', async ({ app, page }) => {
    const res = await app.afterResponse('GET', '/voucher', () => app.goto('/vouchers'));
    expect(res.ok()).toBe(true);

    await expect(page.locator('input[placeholder*="Search" i]').first()).toBeVisible();

    await app.goto('/vouchers/new');
    await expect(page).toHaveURL(/\/vouchers\/new$/);
    await expect(page.locator('form')).toBeVisible();
  });
});
