import { expect, type Locator, type Page } from '@playwright/test';

import { AppPage } from './app.page';

export type ChequeStatusTab = 'All' | 'Received' | 'Deposited' | 'Cleared' | 'Returned';

/** Cheque instruments (/cheque-instruments): status tabs, search, and the deposit / clear / return dialogs. */
export class ChequeInstrumentsPage extends AppPage {
  readonly search: Locator;
  // deposit dialog
  readonly depositBank: Locator;
  readonly confirmDeposit: Locator;
  // clear dialog
  readonly markCleared: Locator;
  // return dialog
  readonly returnReason: Locator;
  readonly bankCharge: Locator;
  readonly customerCharge: Locator;
  readonly markReturned: Locator;

  constructor(page: Page) {
    super(page);
    this.search = page.getByPlaceholder(/Search customer or cheque no/);
    this.depositBank = page.locator('#shopBankId');
    this.confirmDeposit = page.getByRole('button', { name: /Confirm Deposit/ });
    this.markCleared = page.getByRole('button', { name: /Mark Cleared/ });
    this.returnReason = page.locator('#returnReason');
    this.bankCharge = page.locator('#bankCharge');
    this.customerCharge = page.locator('#customerCharge');
    this.markReturned = page.getByRole('button', { name: /Mark Returned/ });
  }

  async gotoList(): Promise<void> {
    await this.goto('/cheque-instruments');
    await expect(this.search).toBeVisible();
  }

  /** Switches the status filter; the list reloads from the API. */
  async showStatus(tab: ChequeStatusTab): Promise<void> {
    const button = this.page.getByRole('group', { name: 'Status filter' }).getByRole('button', { name: tab, exact: true });
    if ((await button.getAttribute('class'))?.includes('btn-primary')) {
      return;
    }
    await this.afterResponse('GET', /\/cheque-instruments\?/, () => button.click());
    await expect(button).toHaveClass(/btn-primary/);
  }

  /** Server-side search by customer name or cheque number. */
  async searchFor(text: string): Promise<void> {
    const wanted = encodeURIComponent(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    await this.afterResponse('GET', new RegExp(`/cheque-instruments\\?.*${wanted}`), () => this.search.fill(text));
  }

  /** Row of the cheque with this number (shown in its own cell). */
  chequeRow(chequeNumber: string): Locator {
    return this.tableRows().filter({ has: this.page.getByRole('cell', { name: chequeNumber, exact: true }) });
  }

  async deposit(chequeNumber: string, bankLabel: string) {
    await this.chequeRow(chequeNumber).getByRole('button', { name: /Deposit/ }).click();
    await this.depositBank.selectOption({ label: bankLabel });
    return this.afterResponse('PATCH', /\/cheque-instruments\/[^/]+\/deposit$/, () => this.confirmDeposit.click());
  }

  async clear(chequeNumber: string) {
    await this.chequeRow(chequeNumber).getByRole('button', { name: /Clear/ }).click();
    return this.afterResponse('PATCH', /\/cheque-instruments\/[^/]+\/clear$/, () => this.markCleared.click());
  }

  /** Bank charge is only offered for deposited cheques (the field is absent for RECEIVED ones). */
  async returnCheque(chequeNumber: string, opts: { reason: string; bankCharge?: number; customerCharge?: number }) {
    await this.chequeRow(chequeNumber).getByRole('button', { name: /Return/ }).click();
    await expect(this.page.getByRole('heading', { name: /Return Cheque/ })).toBeVisible();
    await this.returnReason.fill(opts.reason);
    await expect(this.returnReason).toHaveValue(opts.reason);
    if (opts.bankCharge !== undefined) {
      await this.bankCharge.fill(String(opts.bankCharge));
      await expect(this.bankCharge).toHaveValue(String(opts.bankCharge));
    }
    if (opts.customerCharge !== undefined) {
      await this.customerCharge.fill(String(opts.customerCharge));
      await expect(this.customerCharge).toHaveValue(String(opts.customerCharge));
    }
    return this.afterResponse('PATCH', /\/cheque-instruments\/[^/]+\/return$/, () => this.markReturned.click());
  }
}
