import { expect, test } from '../../fixtures';
import { isoDate } from '../../support/data';

import {
  activeBank,
  createCompletedTrip,
  createCustomer,
  createSalesInvoice,
  getSalesInvoice,
  uniqueMobile,
} from './arrange';

test.setTimeout(90_000);

test.describe('Trip Receipts', () => {
  async function arrangeTripWithTwoCustomers(api: Parameters<typeof createCustomer>[0], uid: (p: string) => string) {
    const custA = await createCustomer(api, uid('E2E TripA'), uniqueMobile(), '33');
    const custB = await createCustomer(api, uid('E2E TripB'), uniqueMobile(), '27');
    const invA = await createSalesInvoice(api, custA);
    const invB = await createSalesInvoice(api, custB);

    const trip = await createCompletedTrip(api, [
      {
        customerId: custA.id,
        customerName: custA.name,
        invoiceId: invA.id,
        invoiceNumber: invA.invoiceNumber,
        totalAmount: invA.grandTotal,
        outstanding: invA.amountDue,
      },
      {
        customerId: custB.id,
        customerName: custB.name,
        invoiceId: invB.id,
        invoiceNumber: invB.invoiceNumber,
        totalAmount: invB.grandTotal,
        outstanding: invB.amountDue,
      },
    ]);

    return { custA, custB, invA, invB, trip };
  }

  async function pickTrip(app: any, page: import('@playwright/test').Page, tripNumber: string) {
    await app.goto('/group-receipts/trip/new');
    const search = page.locator('#tripSearch');
    await app.afterResponse('GET', /\/trips\/list/, () => search.fill(tripNumber));
    const option = page.locator('.dropdown-menu button.dropdown-item').filter({ hasText: tripNumber }).first();
    await expect(option).toBeVisible();
    await app.afterResponse('GET', /\/trips\//, () => option.click());
    await expect(page.locator('tr.customer-row')).toHaveCount(2);
  }

  test('collects Cash trip receipt for completed trip', async ({ app, page, api, uid }) => {
    const { invA, invB, trip } = await arrangeTripWithTwoCustomers(api, uid);

    await pickTrip(app, page, trip.tripNumber);
    await page.locator('label[for="method-Cash"]').click();

    const response = await app.afterResponse('POST', '/receipt/trip-collection', () =>
      page.getByRole('button', { name: 'Create Receipt' }).click(),
    );
    expect(response.ok()).toBe(true);
    await expect(page).toHaveURL(/\/group-receipts$/);

    expect((await getSalesInvoice(api, invA.id)).amountDue).toBe(0);
    expect((await getSalesInvoice(api, invB.id)).amountDue).toBe(0);
  });

  test('collects Bank Transfer trip receipt for completed trip', async ({ app, page, api, uid }) => {
    const { custA, custB, invA, invB, trip } = await arrangeTripWithTwoCustomers(api, uid);
    const bank = await activeBank(api);

    await pickTrip(app, page, trip.tripNumber);
    await page.locator('label[for="method-Bank Transfer"]').click();

    for (const [idx, name] of [custA.name, custB.name].entries()) {
      const row = page.locator('tr.customer-row').filter({ hasText: name });
      await row.locator('select').first().selectOption(bank.id);
      await row.locator('input[placeholder="Ref no."]').fill(uid(`TRIPNEFT${idx + 1}`));
    }

    const response = await app.afterResponse('POST', '/receipt/trip-collection', () =>
      page.getByRole('button', { name: 'Create Receipt' }).click(),
    );
    expect(response.ok()).toBe(true);
    await expect(page).toHaveURL(/\/group-receipts$/);

    expect((await getSalesInvoice(api, invA.id)).amountDue).toBe(0);
    expect((await getSalesInvoice(api, invB.id)).amountDue).toBe(0);
  });

  test('collects Cheque trip receipt for completed trip', async ({ app, page, api, uid }) => {
    const { custA, custB, invA, invB, trip } = await arrangeTripWithTwoCustomers(api, uid);

    await pickTrip(app, page, trip.tripNumber);
    await page.locator('label[for="method-Cheque"]').click();

    for (const [idx, name] of [custA.name, custB.name].entries()) {
      const row = page.locator('tr.customer-row').filter({ hasText: name });
      await row.locator('input[placeholder="Cheque no."]').fill(String(500001 + idx));
      await row.locator('input[type="date"]').fill(isoDate());
      await row.locator('select').first().selectOption({ index: 1 });
    }

    const response = await app.afterResponse('POST', '/receipt/trip-collection', () =>
      page.getByRole('button', { name: 'Create Receipt' }).click(),
    );
    expect(response.ok()).toBe(true);
    await expect(page).toHaveURL(/\/group-receipts$/);

    expect((await getSalesInvoice(api, invA.id)).amountDue).toBe(0);
    expect((await getSalesInvoice(api, invB.id)).amountDue).toBe(0);
  });
});
