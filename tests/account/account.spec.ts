import { expect, test } from '../../fixtures';

test.describe('Account settings', () => {
  test('change-password validates required fields, mismatch, and wrong current password', async ({ app, page }) => {
    await app.goto('/account/change-password');

    await expect(page.locator('#currentPassword')).toBeVisible();
    await expect(page.locator('#newPassword')).toBeVisible();
    await expect(page.locator('#confirmPassword')).toBeVisible();

    // Submit empty -> validation errors, no API call
    let posted = false;
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().includes('/change-password')) posted = true;
    });
    await page.getByRole('button', { name: /Change Password|Update Password/i }).click();
    await expect(page.getByText('Current password is required')).toBeVisible();
    expect(posted).toBe(false);

    // Mismatch validation
    await page.locator('#currentPassword').fill('wrong-pass');
    await page.locator('#newPassword').fill('NewPass123!');
    await page.locator('#confirmPassword').fill('Different123!');
    await page.locator('#confirmPassword').blur();
    await expect(page.getByText(/do not match|mismatch/i)).toBeVisible();

    // Matching passwords with wrong current password -> API rejects, stays on page
    await page.locator('#confirmPassword').fill('NewPass123!');
    const res = await app.afterResponse('POST', '/change-password', () =>
      page.getByRole('button', { name: /Change Password|Update Password/i }).click(),
    );
    expect(res.ok()).toBe(false);
    await expect(page).toHaveURL(/\/account\/change-password$/);
  });

  test('security page loads authenticator status and can start/cancel setup without enabling 2FA', async ({
    app,
    page,
  }) => {
    await app.goto('/account/security');

    await expect(page.getByRole('heading', { name: 'Authenticator app' })).toBeVisible();
    // Wait for status to finish loading
    await expect(page.getByText('Loading…')).toBeHidden();

    const turnOnBtn = page.getByRole('button', { name: /Set up|Turn on/i });
    if (await turnOnBtn.isVisible()) {
      await turnOnBtn.click();
      await expect(page.getByAltText('Authenticator QR code')).toBeVisible();
      await page.getByRole('button', { name: 'Cancel' }).click();
      await expect(page.getByAltText('Authenticator QR code')).toBeHidden();
    } else {
      await expect(page.getByText('On', { exact: true })).toBeVisible();
    }
  });
});
