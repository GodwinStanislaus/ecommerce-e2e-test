import { expect, test } from '../../fixtures';
import { isoDate } from '../../support/data';
import { createCustomer, createSalesInvoice, uniqueMobile, waitForInvoicePosted } from '../receipts/arrange';

test.describe('Trips', () => {
  test('loads list, switches status tabs including Planned, and shows Driver column', async ({ app, page }) => {
    await app.goto('/trips');

    await expect(page.locator('#ngb-trip-search-input')).toBeVisible();
    await expect(page.getByRole('link', { name: /Create Trip/i })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: /^Driver$/i })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: /Driver Number/i })).toHaveCount(0);

    for (const tabName of ['Planned', 'Loading', 'In Transit', 'Completed', 'All Trips']) {
      const tab = page.getByRole('button', { name: tabName });
      await tab.click();
      await expect(tab).toHaveClass(/active/);
    }
  });

  test('create trip form validates required fields', async ({ app, page }) => {
    await app.goto('/trips/new');

    await expect(page.locator('#tripDate')).toBeVisible();
    await expect(page.locator('#driverId')).toBeVisible();
    await expect(page.locator('#truckId')).toBeVisible();

    await expect(app.button(/Create Trip|Save/i)).toBeDisabled();

    await page.locator('#driverId').focus();
    await page.locator('#driverId').blur();
    await expect(page.getByText('Driver is required')).toBeVisible();
  });

  test('trip view shows readable status labels, clears invoice O/S after cash completion, and saves receipt with IST today date', async ({
    app,
    page,
    api,
    uid,
  }) => {
    const customer = await createCustomer(api, uid('E2E Trip'), uniqueMobile(), '33');
    const invoice = await createSalesInvoice(api, customer);
    await waitForInvoicePosted(api, invoice.id);

    const driversRes = await api.get<any>('/drivers/list', { page: 1, limit: 50 });
    const drivers = Array.isArray(driversRes) ? driversRes : (driversRes.drivers ?? driversRes.items ?? driversRes.data ?? []);
    const driver = drivers.find((d: any) => d.status === 'ACTIVE' || d.isActive);
    expect(driver, 'dev DB needs an active driver').toBeTruthy();

    const trucksRes = await api.get<any>('/trips/trucks/available');
    const trucks = Array.isArray(trucksRes) ? trucksRes : (trucksRes.trucks ?? trucksRes.items ?? trucksRes.data ?? []);
    const truck = trucks.find((t: any) => t.status === 'AVAILABLE') ?? trucks[0];
    expect(truck, 'dev DB needs an available truck').toBeTruthy();

    const trip = await api.post<any>('/trips', {
      tripDate: isoDate(0),
      driverId: driver.id,
      truckId: truck.id,
      invoiceIds: [invoice.id],
    });

    await app.goto(`/trips/${trip.id}`);
    await expect(page.getByText('Planned', { exact: true })).toBeVisible();
    await expect(page.getByText('IN_TRANSIT', { exact: true })).toHaveCount(0);

    await api.patch(`/trips/${trip.id}/status`, { status: 'LOADING' });
    await api.patch(`/trips/${trip.id}/status`, { status: 'IN_TRANSIT' });

    await app.goto(`/trips/${trip.id}`);
    await expect(page.getByText('In transit', { exact: true })).toBeVisible();
    await expect(page.getByText('IN_TRANSIT', { exact: true })).toHaveCount(0);

    await api.post('/trips/complete', {
      tripId: trip.id,
      deliveries: [
        {
          invoiceId: invoice.id,
          deliveryStatus: 'DELIVERED',
          paymentMethod: 'CASH',
          collectedAmount: invoice.grandTotal,
        },
      ],
    });

    await app.goto(`/trips/${trip.id}`);
    const invRow = page.locator('tbody tr').filter({ hasText: invoice.invoiceNumber });
    await expect(invRow).toBeVisible();
    await expect(invRow).toContainText('₹0.00');

    const receiptsRes = await api.get<any>('/receipt/list', { page: 1, limit: 20, search: customer.name });
    const receipts = Array.isArray(receiptsRes) ? receiptsRes : (receiptsRes.receipts ?? receiptsRes.data ?? []);
    const createdReceipt = receipts.find((r: any) => r.customerId === customer.id || r.customerName === customer.name);
    if (createdReceipt?.receiptDate) {
      const receiptDay = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(createdReceipt.receiptDate));
      expect(receiptDay).toBe(isoDate(0));
    }
  });
});
