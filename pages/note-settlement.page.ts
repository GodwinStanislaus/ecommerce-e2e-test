import { expect, type Locator, type Page } from '@playwright/test';

/** The "Settlement" card on an approved sales credit note / purchase debit note view. */
export class NoteSettlementPanel {
  readonly card: Locator;
  readonly usageBadge: Locator;
  readonly openAmount: Locator;
  readonly refundedAmount: Locator;
  readonly alert: Locator;
  readonly success: Locator;
  readonly refundButton: Locator;
  // refund form
  readonly form: Locator;
  readonly amount: Locator;
  readonly method: Locator;
  readonly bankAccount: Locator;
  readonly reason: Locator;
  readonly record: Locator;
  readonly close: Locator;

  constructor(private readonly page: Page) {
    this.card = page.locator('.card').filter({ has: page.locator('.card-header', { hasText: 'Settlement' }) });
    this.usageBadge = this.card.locator('.card-header .badge');
    this.openAmount = this.card.locator('dt', { hasText: 'Open amount' }).locator('+ dd');
    this.refundedAmount = this.card.locator('dt', { hasText: /^Refunded$/ }).locator('+ dd');
    this.alert = this.card.getByRole('alert');
    this.success = this.card.getByRole('status');
    this.refundButton = this.card.getByRole('button', { name: 'Refund', exact: true });
    this.form = this.card.locator('form');
    this.amount = this.form.getByLabel(/^Amount/);
    this.method = this.form.getByLabel(/^Method/);
    this.bankAccount = this.form.getByLabel(/^Bank Account/);
    this.reason = this.form.getByLabel('Reason');
    this.record = this.form.getByRole('button', { name: 'Record refund' });
    this.close = this.form.getByRole('button', { name: 'Close' });
  }

  refundRows(): Locator {
    return this.card.locator('table').filter({ hasText: 'Method' }).locator('tbody tr');
  }

  async expectOpen(text: string): Promise<void> {
    await expect(this.openAmount).toHaveText(`₹${text}`);
  }

  async openForm(): Promise<void> {
    await this.refundButton.click();
    await expect(this.form).toBeVisible();
  }
}
