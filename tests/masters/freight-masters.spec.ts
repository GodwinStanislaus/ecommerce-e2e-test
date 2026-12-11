import { expect, test } from '../../fixtures';

const FREIGHT_MASTER_ROUTES = [
  { name: 'Freight Rate Matrix', path: '/freight-rates' },
  { name: 'Freight Categories', path: '/freight-categories' },
  { name: 'Freight Category Slabs', path: '/freight-category-slabs' },
  { name: 'Distance Zones', path: '/distance-zones' },
  { name: 'Weight Classes', path: '/weight-classes' },
  { name: 'Upstairs Surcharge', path: '/upstairs-surcharge' },
  { name: 'Business Groups', path: '/business-groups' },
  { name: 'Group Exceptions', path: '/business-group-exceptions' },
  { name: 'Product Exceptions', path: '/product-freight-exceptions' },
] as const;

test.describe('Freight Rate Masters', () => {
  for (const { name, path } of FREIGHT_MASTER_ROUTES) {
    test(`${name} (${path}) loads cleanly`, async ({ app, page }) => {
      await app.goto(path);
      await expect(page.locator('table, .card, .alert').first()).toBeVisible();
    });
  }
});
