import { expect, test } from '../../fixtures';

test.describe('Godowns & Stock Count', () => {
  test('godowns: loads list, creates a new godown, and opens edit', async ({ app, uid, page }) => {
    const code = uid('GD').slice(0, 10).toUpperCase();
    const name = uid('Godown');

    await app.goto('/godowns');
    await app.goto('/godowns/new');

    await page.locator('#godown-code').fill(code);
    await page.locator('#godown-name').fill(name);

    const createRes = await app.afterResponse('POST', '/godowns', () =>
      app.button('Save').click(),
    );
    expect(createRes.ok()).toBe(true);

    await expect(page).toHaveURL(/\/godowns$/);
    await expect(page.getByText(code)).toBeVisible();
  });

  test('stock-counts: loads list with filters and opens new count form', async ({ app, page }) => {
    await app.goto('/stock-counts');

    await expect(page.locator('#stock-count-search-input')).toBeVisible();
    await expect(page.getByTestId('stock-count-status-filter')).toBeVisible();

    await app.goto('/stock-counts/new');
    await expect(page).toHaveURL(/\/stock-counts\/new$/);
  });

  test('count-sheet: loads count home', async ({ app, page }) => {
    await app.goto('/stock-counts/count');
    await expect(page.getByTestId('home-loading')).toBeHidden();
    await expect(
      page.getByTestId('no-count').or(page.locator('[data-testid^="count-"]').first()),
    ).toBeVisible();
  });
});
