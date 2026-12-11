import { expect, test } from '../../fixtures';

test.describe('Business Profile', () => {
  test('loads business profile list and opens profile edit form', async ({ app, api, page }) => {
    await app.goto('/business-profile');
    await expect(page.locator('table, .card').first()).toBeVisible();

    const profiles = await api.get<Array<{ id: string }>>('/business-profile');
    test.skip(profiles.length === 0, 'No business profiles available');

    await app.goto(`/business-profile/${profiles[0]!.id}/edit`);
    await expect(page.locator('form')).toBeVisible();
  });
});
