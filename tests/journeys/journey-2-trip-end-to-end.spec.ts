import { expect, test } from '../../fixtures';
import { AccountingLedgerPage } from '../../pages/accounting-ledger.page';
import { money } from '../../support/data';
import {
  activeBank,
  createCustomer,
  createSalesInvoice,
  getSalesInvoice,
  uniqueMobile,
  waitForInvoicePosted,
} from '../receipts/arrange';

test.setTimeout(150_000);

test.describe('Journey 2: Trip End-to-End & Trip Receipt', () => {
  test('SO -> Invoice -> Create Trip UI -> Complete Trip UI (Settle Later) -> Trip Receipt -> Customer & Accounting Ledgers', async ({
    app,
    page,
    api,
    uid,
  }) => {
    const customer = await createCustomer(api, uid('E2E J2Trip'), uniqueMobile(), '33');
    const invoice = await createSalesInvoice(api, customer);
    await waitForInvoicePosted(api, invoice.id);

    // Fetch an active driver and available truck for the UI typeaheads.
    const driversRes = await api.get<any>('/drivers/list', { page: 1, limit: 50 });
    const drivers = Array.isArray(driversRes) ? driversRes : (driversRes.drivers ?? driversRes.items ?? driversRes.data ?? []);
    const driver = drivers.find((d: any) => d.status === 'ACTIVE' || d.isActive);
    expect(driver, 'dev DB needs an active driver').toBeTruthy();

    const trucksRes = await api.get<any>('/trips/trucks/available');
    const trucks = Array.isArray(trucksRes) ? trucksRes : (trucksRes.trucks ?? trucksRes.items ?? trucksRes.data ?? []);
    const truck = trucks.find((t: any) => t.status === 'AVAILABLE') ?? trucks[0];
    expect(truck, 'dev DB needs an available truck').toBeTruthy();

    // 1. Create Trip via UI (/trips/new)
    await app.goto('/trips/new');
    await page.locator('#driverId').fill(driver.name);
    const driverOpt = page.locator('ngb-typeahead-window button.dropdown-item').filter({ hasText: driver.name }).first();
    await expect(driverOpt).toBeVisible();
    await driverOpt.click();

    await page.locator('#truckId').fill(truck.vehicleNumber);
    const truckOpt = page.locator('ngb-typeahead-window button.dropdown-item').filter({ hasText: truck.vehicleNumber }).first();
    await expect(truckOpt).toBeVisible();
    await truckOpt.click();

    await app.afterResponse('GET', '/trips/pending-invoices-for-trip', () =>
      page.locator('#invoiceSearch').fill(customer.name),
    );
    const invCheckbox = page.locator(`#inv-${invoice.id}`);
    await expect(invCheckbox).toBeVisible();
    await invCheckbox.check();

    const createTripBtn = page.getByRole('button', { name: 'Create Trip' });
    await expect(createTripBtn).toBeEnabled();
    const createTripRes = await app.afterResponse('POST', /\/trips$/, () => createTripBtn.click());
    expect(createTripRes.status()).toBe(201);
    const createdTrip = await createTripRes.json();
    await expect(page).toHaveURL(/\/trips$/);

    // 2. Complete Trip via UI (/trips/:id/complete) with Settle Later
    await app.goto(`/trips/${createdTrip.id}/complete`);
    const settleLaterBtn = page.getByRole('button', { name: /Settle Later/i });
    await expect(settleLaterBtn).toBeVisible();
    await settleLaterBtn.click();

    const confirmDialog = page.getByRole('dialog');
    if (await confirmDialog.isVisible()) {
      await confirmDialog.locator('button.btn-primary, button.btn-warning, button.btn-danger').last().click();
    }

    const closeTripBtn = page.getByRole('button', { name: /Close Trip & Settle Later/i });
    await expect(closeTripBtn).toBeVisible();
    const completeRes = await app.afterResponse('POST', '/trips/complete', () => closeTripBtn.click());
    expect(completeRes.ok()).toBe(true);
    await expect(page).toHaveURL(new RegExp(`/trips/${createdTrip.id}$`));

    // 3. Collect Trip Receipt via UI (/group-receipts/trip/new) using Bank Transfer
    const bank = await activeBank(api);
    const refNo = uid('J2TRIP');
    await app.goto('/group-receipts/trip/new');
    await app.afterResponse('GET', /\/trips\/list/, () => page.locator('#tripSearch').fill(createdTrip.tripNumber));
    const tripOpt = page.locator('.dropdown-menu button.dropdown-item').filter({ hasText: createdTrip.tripNumber }).first();
    await expect(tripOpt).toBeVisible();
    await app.afterResponse('GET', /\/trips\//, () => tripOpt.click());

    const row = page.locator('tr.customer-row').filter({ hasText: customer.name });
    await expect(row).toBeVisible();
    await page.locator('label[for="method-Bank Transfer"]').click();
    await row.locator('select').first().selectOption(bank.id);
    await row.locator('input[placeholder="Ref no."]').fill(refNo);

    const receiptRes = await app.afterResponse('POST', '/receipt/trip-collection', () =>
      page.getByRole('button', { name: 'Create Receipt' }).click(),
    );
    expect(receiptRes.ok()).toBe(true);
    await expect(page).toHaveURL(/\/group-receipts$/);

    // 4. Verify Invoice PAID & Customer + Accounting Ledgers
    const settledInv = await getSalesInvoice(api, invoice.id);
    expect(settledInv.amountDue).toBe(0);

    await expect
      .poll(
        async () => money(Number((await api.get<any>(`/customer-ledger/customer/${customer.id}/balance`)).balance)),
        { timeout: 30_000 },
      )
      .toBe(0);

    await app.goto('/ledger/customer');
    await app.afterResponse('GET', '/customer-ledger', () =>
      page.locator('#ngb-ledger-search-input').fill(invoice.invoiceNumber),
    );
    await expect(page.locator('table tbody tr').filter({ hasText: invoice.invoiceNumber }).first()).toBeVisible();

    const accounting = new AccountingLedgerPage(page);
    await accounting.open();
    await app.afterResponse('GET', '/accounting-ledger', () =>
      page.getByPlaceholder('Search reference…').fill(invoice.invoiceNumber),
    );
    await expect(page.locator('table tbody tr').filter({ hasText: invoice.invoiceNumber }).first()).toBeVisible();
  });
});
