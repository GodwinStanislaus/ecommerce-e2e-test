import type { Locator, Page } from '@playwright/test';

import { AppPage } from './app.page';

/** Accounting Ledger list (/ledger/accounting): reference-type filter, date range, account filter. */
export class AccountingLedgerPage extends AppPage {
  readonly referenceType: Locator;

  constructor(page: Page) {
    super(page);
    // The filter <select> has no label or id; it is the one that offers "All"/"Sales Invoice"-style types.
    this.referenceType = page.locator('select[formcontrolname="referenceType"]');
  }

  async open(): Promise<void> {
    await this.goto('/ledger/accounting');
  }
}
