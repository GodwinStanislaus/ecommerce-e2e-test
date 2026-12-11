import { expect, test } from '../../fixtures';
import { isoDate, money } from '../../support/data';

import { createCustomer, createReceipt, createSalesInvoice, uniqueMobile } from './arrange';

test.setTimeout(120_000);

/** A cheque that was never deposited cannot carry a bank charge: the API answers 400 VALIDATION_ERROR. */
test.describe('Cheque return: bank charge on a RECEIVED cheque', () => {
  test('is rejected, while a customer charge alone is accepted', async ({ api, uid }) => {
    const customer = await createCustomer(api, uid('E2E Cust'), uniqueMobile());
    const invoice = await createSalesInvoice(api, customer);
    const reference = uid('CHQ');
    await createReceipt(api, {
      customerId: customer.id,
      invoiceId: invoice.id,
      amount: 500,
      method: 'Cheque',
      reference,
    });

    const find = async () => {
      const list = await api.get('/cheque-instruments', { customerId: customer.id, search: reference });
      return (list.items ?? []).find((c: any) => c.instrumentNumber === reference);
    };
    const cheque = await find();
    expect(cheque).toMatchObject({ status: 'RECEIVED' });

    // Receipts post to the ledger asynchronously; wait until the customer's balance reflects the payment.
    await expect
      .poll(
        async () => money(Number((await api.get(`/customer-ledger/customer/${customer.id}/balance`)).balance)),
        { timeout: 30_000 },
      )
      .toBe(money(invoice.grandTotal - 500));

    await test.step('bank charge > 0 is rejected and the cheque stays RECEIVED', async () => {
      const res = await api.raw().patch(`/cheque-instruments/${cheque.id}/return`, {
        data: { returnDate: isoDate(), returnReason: 'Insufficient funds', bankCharge: 10 },
      });
      expect(res.status()).toBe(400);
      expect(await res.text()).toContain('VALIDATION_ERROR');
      expect(await find()).toMatchObject({ status: 'RECEIVED' });
    });

    await test.step('a customer charge alone is accepted', async () => {
      const res = await api.raw().patch(`/cheque-instruments/${cheque.id}/return`, {
        data: { returnDate: isoDate(), returnReason: 'Insufficient funds', customerCharge: 10 },
      });
      expect(res.status(), await res.text()).toBe(200);
      const returned = await find();
      expect(returned).toMatchObject({ status: 'RETURNED' });
      expect(Number(returned.customerCharge)).toBe(10);
      expect(Number(returned.bankCharge ?? 0)).toBe(0);
    });
  });
});
