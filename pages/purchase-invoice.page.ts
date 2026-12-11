import { expect, type Locator, type Page } from '@playwright/test';

import { AppPage } from './app.page';

/** Purchase invoice list and view. */
export class PurchaseInvoicePage extends AppPage {
  // list
  readonly search: Locator;
  readonly tabUnpaid: Locator;
  readonly tabPartial: Locator;
  readonly tabPaid: Locator;
  readonly tabAll: Locator;

  // view
  readonly recordPayment: Locator;
  readonly correct: Locator;

  constructor(page: Page) {
    super(page);
    this.search = page.getByPlaceholder('Search by GRN or supplier…');
    this.tabUnpaid = page.getByRole('button', { name: 'Unpaid', exact: true });
    this.tabPartial = page.getByRole('button', { name: 'Partial', exact: true });
    this.tabPaid = page.getByRole('button', { name: 'Paid', exact: true });
    this.tabAll = page.getByRole('button', { name: 'All', exact: true });

    this.recordPayment = page.getByRole('button', { name: 'Record Payment' });
    this.correct = page.getByRole('button', { name: 'Correct' });
  }

  async gotoList(): Promise<void> {
    await this.goto('/purchase-invoices');
    await expect(this.search).toBeVisible();
  }

  async gotoView(id: string): Promise<void> {
    await this.goto(`/purchase-invoices/${id}`);
  }

  /** Row by the supplier's bill number (unique per test). */
  rowByBill(billNo: string): Locator {
    return this.rowContaining(billNo);
  }
}
