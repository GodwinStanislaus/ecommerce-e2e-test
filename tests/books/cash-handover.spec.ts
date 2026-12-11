import { expect, test } from '../../fixtures';

test.describe('Cash Handover', () => {
  test('loads handover form and validates required fields', async ({ app, page }) => {
    await app.goto('/cash-handover');

    await expect(page.getByRole('heading', { name: 'Cash Handover' })).toBeVisible();
    await expect(page.getByText('To Account')).toBeVisible();

    const fromSelect = page.locator('#fromAccountId');
    if (await fromSelect.isVisible()) {
      await app.button(/Transfer Cash/i).click();
      await expect(page.getByText(/Please select the source cash account/i)).toBeVisible();
    } else {
      await expect(
        page.getByText(/No personal cash accounts found|No cash account assigned/i),
      ).toBeVisible();
    }
  });
});
