import { expect, test } from '../../fixtures';
import { ChequeInstrumentsPage } from '../../pages/cheque-instruments.page';
import { ReceiptPage } from '../../pages/receipt.page';
import { money } from '../../support/data';

import { activeBank, createCustomer, createSalesInvoice, uniqueMobile } from './arrange';

test.setTimeout(180_000);

const PART_PAYMENT = 1000;

/**
 * Sales order -> invoice, paid in two cheque receipts: the first is deposited and clears, the second is
 * deposited and bounces with a bank charge and/or a charge billed to the customer. Only the customer
 * charge lands on the customer's balance.
 */
test.describe('Cheque receipts: partial clear, then bounce with charges', () => {
  const cases = [
    { name: 'bank ₹20 and customer ₹50', bankCharge: 20, customerCharge: 50 },
    { name: 'customer ₹30 only', customerCharge: 30 },
    { name: 'bank ₹25 only', bankCharge: 25 },
  ];
  for (const { name, bankCharge, customerCharge } of cases) {
    test(`second cheque bounces with ${name}`, async ({ page, api, uid }) => {
      const customer = await createCustomer(api, uid('E2E Cust'), uniqueMobile());
      const invoice = await createSalesInvoice(api, customer);
      const bank = await activeBank(api);
      const bankLabel = `${bank.bankName} — ${bank.accountNumber}`;
      const remainder = money(invoice.grandTotal - PART_PAYMENT);
      const chequeOne = uid('CHQ1');
      const chequeTwo = uid('CHQ2');

      const receipts = new ReceiptPage(page);
      const cheques = new ChequeInstrumentsPage(page);

      const chequeStatus = async (chequeNumber: string) => {
        const list = await api.get('/cheque-instruments', { customerId: customer.id, search: chequeNumber });
        return (list.items ?? []).find((c: any) => c.instrumentNumber === chequeNumber);
      };
      const invoiceNow = () => api.get(`/sales-invoice/${invoice.id}`);
      const balance = async () => Number((await api.get(`/customer-ledger/customer/${customer.id}/balance`)).balance);
      // Receipts post to the ledger asynchronously; wait until the customer's balance shows the payment.
      const waitForBalance = (expected: number) =>
        expect.poll(async () => money(await balance()), { timeout: 30_000 }).toBe(money(expected));

      await test.step('first cheque pays part of the invoice', async () => {
        await receipts.gotoNew();
        await receipts.pickCustomer(customer.name);
        await receipts.selectInvoice(invoice.invoiceNumber);
        await receipts.fillPayment({ amount: PART_PAYMENT, method: 'Cheque', reference: chequeOne });
        const response = await receipts.submitReceipt();
        expect(response.status()).toBe(201);

        const after = await invoiceNow();
        expect(after.paymentStatus).toBe('PARTIAL_PAID');
        expect(Number(after.amountDue)).toBe(remainder);
        expect(await chequeStatus(chequeOne)).toMatchObject({ status: 'RECEIVED', amount: PART_PAYMENT });
        await waitForBalance(invoice.grandTotal - PART_PAYMENT);
      });

      await test.step('deposit and clear the first cheque', async () => {
        await cheques.gotoList();
        await cheques.searchFor(chequeOne);
        await expect(cheques.chequeRow(chequeOne)).toBeVisible();
        expect((await cheques.deposit(chequeOne, bankLabel)).status()).toBe(200);
        await expect.poll(async () => (await chequeStatus(chequeOne)).status).toBe('DEPOSITED');

        await cheques.showStatus('Deposited');
        await expect(cheques.chequeRow(chequeOne)).toBeVisible();
        expect((await cheques.clear(chequeOne)).status()).toBe(200);
        await expect.poll(async () => (await chequeStatus(chequeOne)).status).toBe('CLEARED');

        // Clearing moves money between books only; the invoice still owes the remainder.
        expect(Number((await invoiceNow()).amountDue)).toBe(remainder);
      });

      await test.step('second cheque pays the remaining amount', async () => {
        await receipts.gotoNew();
        await receipts.pickCustomer(customer.name);
        await receipts.selectInvoice(invoice.invoiceNumber);
        await expect(receipts.amount).toHaveValue(String(remainder));
        await receipts.fillPayment({ method: 'Cheque', reference: chequeTwo });
        const response = await receipts.submitReceipt();
        expect(response.status()).toBe(201);

        const after = await invoiceNow();
        expect(Number(after.amountDue)).toBe(0);
        expect(after.paymentStatus).toBe('PAID');
        expect(await chequeStatus(chequeTwo)).toMatchObject({ status: 'RECEIVED', amount: remainder });
        await waitForBalance(0);
      });

      await test.step('deposit the second cheque', async () => {
        await cheques.gotoList();
        await cheques.searchFor(chequeTwo);
        await expect(cheques.chequeRow(chequeTwo)).toBeVisible();
        expect((await cheques.deposit(chequeTwo, bankLabel)).status()).toBe(200);
        await expect.poll(async () => (await chequeStatus(chequeTwo)).status).toBe('DEPOSITED');
      });

      await test.step(`bounce it with ${name}`, async () => {
        await cheques.showStatus('Deposited');
        await expect(cheques.chequeRow(chequeTwo)).toBeVisible();
        const response = await cheques.returnCheque(chequeTwo, { reason: 'Insufficient funds', bankCharge, customerCharge });
        expect(response.status()).toBe(200);

        // The cheque is RETURNED with both charges recorded (unset ones are stored as null or 0).
        const returned = await chequeStatus(chequeTwo);
        expect(returned).toMatchObject({ status: 'RETURNED', returnReason: 'Insufficient funds' });
        expect(Number(returned.bankCharge ?? 0)).toBe(bankCharge ?? 0);
        expect(Number(returned.customerCharge ?? 0)).toBe(customerCharge ?? 0);

        // The bounced payment no longer counts: the invoice is partly paid again, by the cleared cheque only.
        const after = await invoiceNow();
        expect(after.paymentStatus).toBe('PARTIAL_PAID');
        expect(Number(after.amountDue)).toBe(remainder);

        // Customer now owes the bounced amount plus the customer charge; the bank charge is not billed to them.
        await waitForBalance(remainder + (customerCharge ?? 0));

        // The first cheque is untouched.
        expect((await chequeStatus(chequeOne)).status).toBe('CLEARED');
      });

      await test.step('the returned cheque is listed under Returned', async () => {
        await cheques.gotoList();
        await cheques.searchFor(chequeTwo);
        await cheques.showStatus('Returned');
        await expect(cheques.chequeRow(chequeTwo)).toContainText('RETURNED');
      });
    });
  }
});
