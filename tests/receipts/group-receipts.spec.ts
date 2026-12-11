import { expect, test } from '../../fixtures';
import { isoDate } from '../../support/data';

import {
  activeBank,
  createCustomer,
  createSalesInvoice,
  getSalesInvoice,
  uniqueMobile,
  waitForInvoicePosted,
} from './arrange';

test.setTimeout(90_000);

test.describe('Group Receipts', () => {
  test('loads list with type and status filters', async ({ app, page }) => {
    const res = await app.afterResponse('GET', '/group-receipts', () => app.goto('/group-receipts'));
    expect(res.ok()).toBe(true);

    await expect(page.locator('#typeFilter')).toBeVisible();
    await expect(page.locator('#statusFilter')).toBeVisible();

    await page.locator('#typeFilter').selectOption('BATCH');
    await page.locator('#statusFilter').selectOption('ACTIVE');
    await expect(page.locator('#typeFilter')).toHaveValue('BATCH');
    await expect(page.locator('#statusFilter')).toHaveValue('ACTIVE');
  });

  test('navigates to create group receipt and trip receipt forms', async ({ app, page }) => {
    await app.goto('/group-receipts/create');
    await expect(page).toHaveURL(/\/group-receipts\/create$/);

    await app.goto('/group-receipts/trip/new');
    await expect(page).toHaveURL(/\/group-receipts\/trip\/new$/);
  });

  async function pickGroupCustomer(page: import('@playwright/test').Page, customerName: string) {
    const search = page.locator('#customerSearch');
    await search.fill(customerName);
    const option = page.locator('ngb-typeahead-window button.dropdown-item').filter({ hasText: customerName }).first();
    await expect(option).toBeVisible();
    await option.click();
    await expect(page.locator('table.customer-table tbody tr').filter({ hasText: customerName })).toBeVisible();
  }

  async function waitForPendingCustomer(api: Parameters<typeof createCustomer>[0], name: string) {
    await expect
      .poll(
        async () => {
          const list = await api.get<any[]>('/sales-invoice/payment-pending-customers', { search: name });
          const match = (Array.isArray(list) ? list : []).find((c: any) => c.customerName === name);
          return Number(match?.overallOutstanding ?? 0);
        },
        { timeout: 30_000 },
      )
      .toBeGreaterThan(0);
  }

  async function arrangeTwoCustomerInvoices(api: Parameters<typeof createCustomer>[0], uid: (p: string) => string) {
    const custA = await createCustomer(api, uid('E2E GrpA'), uniqueMobile(), '33');
    const custB = await createCustomer(api, uid('E2E GrpB'), uniqueMobile(), '27');
    const invA = await createSalesInvoice(api, custA);
    const invB = await createSalesInvoice(api, custB);
    await waitForInvoicePosted(api, invA.id);
    await waitForInvoicePosted(api, invB.id);
    await waitForPendingCustomer(api, custA.name);
    await waitForPendingCustomer(api, custB.name);
    return { custA, custB, invA, invB };
  }

  test('collects Cash group receipt across two customers', async ({ app, page, api, uid }) => {
    const { custA, custB, invA, invB } = await arrangeTwoCustomerInvoices(api, uid);

    await app.goto('/group-receipts/create');
    await pickGroupCustomer(page, custA.name);
    await pickGroupCustomer(page, custB.name);

    await page.locator('label[for="method-cash"]').click();
    await expect(page.getByText('2 customers')).toBeVisible();

    const response = await app.afterResponse('POST', '/receipt/payment-collection', () =>
      page.getByRole('button', { name: 'Collect' }).click(),
    );
    expect(response.ok()).toBe(true);
    await expect(page).toHaveURL(/\/receipt$/);

    expect((await getSalesInvoice(api, invA.id)).amountDue).toBe(0);
    expect((await getSalesInvoice(api, invB.id)).amountDue).toBe(0);
  });

  test('collects Bank Transfer group receipt across two customers', async ({ app, page, api, uid }) => {
    const { custA, custB, invA, invB } = await arrangeTwoCustomerInvoices(api, uid);
    const bank = await activeBank(api);

    await app.goto('/group-receipts/create');
    await pickGroupCustomer(page, custA.name);
    await pickGroupCustomer(page, custB.name);

    await page.locator('label[for="method-bank"]').click();

    for (const [idx, name] of [custA.name, custB.name].entries()) {
      const row = page.locator('table.customer-table tbody tr').filter({ hasText: name });
      await row.locator('select.shop-bank-select').selectOption(bank.id);
      await row.locator('input.ref-number-input').fill(uid(`NEFT${idx + 1}`));
    }

    const response = await app.afterResponse('POST', '/receipt/payment-collection', () =>
      page.getByRole('button', { name: 'Collect' }).click(),
    );
    expect(response.ok()).toBe(true);
    await expect(page).toHaveURL(/\/receipt$/);

    expect((await getSalesInvoice(api, invA.id)).amountDue).toBe(0);
    expect((await getSalesInvoice(api, invB.id)).amountDue).toBe(0);
  });

  test('collects Cheque group receipt across two customers', async ({ app, page, api, uid }) => {
    const { custA, custB, invA, invB } = await arrangeTwoCustomerInvoices(api, uid);

    await app.goto('/group-receipts/create');
    await pickGroupCustomer(page, custA.name);
    await pickGroupCustomer(page, custB.name);

    await page.locator('label[for="method-cheque"]').click();

    for (const [idx, name] of [custA.name, custB.name].entries()) {
      const row = page.locator('table.customer-table tbody tr').filter({ hasText: name });
      await row.locator('input.cheque-number-input').fill(String(400001 + idx));
      await row.locator('input[type="date"]').fill(isoDate());
      await row.locator('select').selectOption({ index: 1 });
    }

    const response = await app.afterResponse('POST', '/receipt/payment-collection', () =>
      page.getByRole('button', { name: 'Collect' }).click(),
    );
    expect(response.ok()).toBe(true);
    await expect(page).toHaveURL(/\/receipt$/);

    expect((await getSalesInvoice(api, invA.id)).amountDue).toBe(0);
    expect((await getSalesInvoice(api, invB.id)).amountDue).toBe(0);
  });
});
