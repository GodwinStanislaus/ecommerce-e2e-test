import { CreditDebitNotePage } from '../../pages/credit-debit-note.page';
import { NoteSettlementPanel } from '../../pages/note-settlement.page';
import { expect, test } from '../../fixtures';
import type { ApiClient } from '../../support/api-client';
import {
  createApprovedPurchaseDebitNote,
  createOpenSalesCreditNote,
  createSupplier,
  inr,
  refundNote,
  type ArrangedNote,
} from './arrange';

// Arranging a paid invoice with a credit note takes several API calls and polls, more than the default timeout.
test.setTimeout(150_000);

interface Kind {
  title: string;
  /** Heading of the refund form: who pays whom. */
  direction: string;
  arrange: (api: ApiClient, uid: (prefix?: string) => string) => Promise<ArrangedNote>;
  /** Purchase debit notes carry a usage status badge ("Unused" until something is applied or refunded). */
  hasUsageStatus: boolean;
}

const kinds: Kind[] = [
  {
    title: 'sales credit note',
    direction: 'Pay to customer',
    arrange: async (api, uid) => (await createOpenSalesCreditNote(api, uid)).note,
    hasUsageStatus: false,
  },
  {
    title: 'purchase debit note',
    direction: 'Receive from supplier',
    arrange: async (api, uid) => {
      const supplier = await createSupplier(api, uid('E2E Note Sup'));
      return createApprovedPurchaseDebitNote(api, supplier.id, uid('pdn'), { unitPrice: 500 });
    },
    hasUsageStatus: true,
  },
];

for (const kind of kinds) {
  test.describe(`Note settlement panel: ${kind.title}`, () => {
    let cdn: CreditDebitNotePage;
    let panel: NoteSettlementPanel;

    test.beforeEach(({ page }) => {
      cdn = new CreditDebitNotePage(page);
      panel = new NoteSettlementPanel(page);
    });

    test('shows the open amount and the usage status', async ({ api, uid }) => {
      const note = await kind.arrange(api, uid);
      await cdn.gotoView(note.id);
      await expect(panel.card).toBeVisible();
      await panel.expectOpen(inr(note.open));
      if (kind.hasUsageStatus) {
        await expect(panel.usageBadge).toHaveText('Unused');
      }
      await expect(panel.refundButton).toBeVisible();
    });

    test('refund form offers amount, method, bank account and reason, prefilled with the open amount', async ({ api, uid }) => {
      const note = await kind.arrange(api, uid);
      await cdn.gotoView(note.id);
      await panel.openForm();
      await expect(panel.form).toContainText(kind.direction);
      await expect(panel.amount).toHaveValue(String(note.open));
      await expect(panel.method).toBeVisible();
      await expect(panel.bankAccount).toBeVisible();
      await expect(panel.reason).toBeVisible();

      // Cash moves no bank money, so the bank account drops out of the form.
      await panel.method.selectOption('Cash');
      await expect(panel.bankAccount).toBeHidden();
      await panel.method.selectOption('Bank Transfer');
      await expect(panel.bankAccount).toBeVisible();

      await panel.close.click();
      await expect(panel.form).toBeHidden();
      await expect(panel.refundButton).toBeVisible();
    });

    test('refuses more than two decimals, zero and more than the open amount', async ({ api, uid }) => {
      const note = await kind.arrange(api, uid);
      await cdn.gotoView(note.id);
      await panel.openForm();

      await panel.amount.fill('1.234');
      await panel.record.click();
      await expect(panel.form.getByText('Use at most 2 decimal places.')).toBeVisible();

      await panel.amount.fill('0');
      await panel.record.click();
      await expect(panel.form.getByText('Enter an amount of at least ₹0.01.')).toBeVisible();

      await panel.amount.fill(String(note.open + 1));
      await panel.record.click();
      await expect(panel.form.getByText(`Cannot be more than the open ₹${inr(note.open)}.`)).toBeVisible();

      // Nothing was recorded.
      const saved = await api.get<any[]>(`/credit-debit-notes/${note.id}/refunds`);
      expect(saved).toHaveLength(0);
    });

    test('a refund that exceeds what is left open (changed behind the form) shows the API error inline', async ({ api, uid }) => {
      const note = await kind.arrange(api, uid);
      await cdn.gotoView(note.id);
      await panel.openForm(); // prefilled with the full open amount
      await refundNote(api, note.id, Math.min(1, note.open)); // someone else refunds part of it

      const res = await cdn.afterResponse('POST', `/credit-debit-notes/${note.id}/refund`, () => panel.record.click());
      expect(res.status()).toBe(400);
      await expect(panel.alert).toContainText('The refund is more than this note has left open. Enter a smaller amount.');
    });

    test('records a partial refund, then cancelling it reopens the note', async ({ api, uid }) => {
      const note = await kind.arrange(api, uid);
      const part = Math.min(1, note.open);
      await cdn.gotoView(note.id);
      await panel.openForm();
      await panel.amount.fill(String(part));
      await panel.method.selectOption('Bank Transfer');
      await panel.bankAccount.selectOption({ index: 1 });
      await panel.reason.fill('E2E part refund');
      const res = await cdn.afterResponse('POST', `/credit-debit-notes/${note.id}/refund`, () => panel.record.click());
      expect(res.ok()).toBeTruthy();

      await expect(panel.success).toHaveText('Refund recorded.');
      await panel.expectOpen(inr(note.open - part));
      await expect(panel.refundedAmount).toHaveText(`₹${inr(part)}`);
      const row = panel.refundRows().filter({ hasText: 'E2E part refund' });
      await expect(row).toContainText('Active');

      const refunds = await api.get<any[]>(`/credit-debit-notes/${note.id}/refunds`);
      expect(refunds).toHaveLength(1);
      expect(Number(refunds[0].amount)).toBeCloseTo(part, 2);

      // Cancel: the first click asks, the second reverses.
      await row.getByRole('button', { name: 'Cancel refund' }).click();
      await expect(row).toContainText('Reverse this refund?');
      await cdn.afterResponse('POST', /\/refunds\/[^/]+\/cancel$/, () => row.getByRole('button', { name: 'Yes, cancel' }).click());

      await expect(panel.success).toHaveText('Refund cancelled. The note is open again.');
      await panel.expectOpen(inr(note.open));
      await expect(row).toContainText('Cancelled');
      await expect(panel.refundedAmount).toBeHidden();
      await expect(panel.refundButton).toBeVisible();
      if (kind.hasUsageStatus) {
        await expect(panel.usageBadge).toHaveText('Unused');
      }
    });

    test('a full refund closes the note: no open amount and no Refund button', async ({ api, uid }) => {
      const note = await kind.arrange(api, uid);
      await cdn.gotoView(note.id);
      await panel.openForm();
      await panel.amount.fill(String(note.open));
      await panel.bankAccount.selectOption({ index: 1 });
      await cdn.afterResponse('POST', `/credit-debit-notes/${note.id}/refund`, () => panel.record.click());

      await expect(panel.success).toHaveText('Refund recorded.');
      await panel.expectOpen('0.00');
      await expect(panel.refundButton).toBeHidden();
      if (kind.hasUsageStatus) {
        await expect(panel.usageBadge).not.toHaveText('Unused');
      }
    });

    test('cancelling the note is refused inline while a refund is active', async ({ page, api, uid }) => {
      const note = await kind.arrange(api, uid);
      await refundNote(api, note.id, Math.min(1, note.open));

      await cdn.gotoView(note.id);
      await cdn.cancelNote.click();
      const res = await cdn.afterResponse('PATCH', `/credit-debit-notes/${note.id}/cancel`, () => cdn.confirmCancel.click());
      expect(res.status()).toBe(400);
      await expect(page.getByRole('alert').filter({ hasText: 'This note has an active refund. Cancel the refund first' })).toBeVisible();

      const saved = await api.get(`/credit-debit-notes/${note.id}`);
      expect(saved.status).toBe('APPROVED');
    });
  });
}

test.describe('Note list: purchase debit notes', () => {
  test('shows the usage status and the open amount', async ({ page, api, uid }) => {
    const cdn = new CreditDebitNotePage(page);
    const supplier = await createSupplier(api, uid('E2E Note Sup'));
    const note = await createApprovedPurchaseDebitNote(api, supplier.id, uid('pdn'), { unitPrice: 500 });

    await cdn.gotoList();
    await cdn.afterResponse('GET', '/credit-debit-notes/list', () => cdn.search.fill(note.noteNumber));
    const row = cdn.rowByNote(note.noteNumber);
    await expect(row).toBeVisible();
    const balance = cdn.balanceCell(note.noteNumber);
    await expect(balance).toContainText('Unused');
    await expect(balance).toContainText(`₹${inr(note.open)}`);

    // Once the whole credit is refunded the badge changes and the open amount disappears.
    await refundNote(api, note.id, note.open);
    await cdn.afterResponse('GET', '/credit-debit-notes/list', () => page.reload());
    await cdn.afterResponse('GET', '/credit-debit-notes/list', () => cdn.search.fill(note.noteNumber));
    await expect(row).toBeVisible();
    await expect(balance).not.toContainText('Unused');
    await expect(balance).not.toContainText(`₹${inr(note.open)}`);
  });
});
