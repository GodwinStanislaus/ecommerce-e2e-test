import { expect, test } from '../../fixtures';
import { ReceiptPage } from '../../pages/receipt.page';
import { isoDate } from '../../support/data';

import {
  activeBank,
  bankOptionLabel,
  createCustomer,
  createSalesInvoice,
  uniqueMobile,
} from './arrange';

test.setTimeout(90_000);

const STATE_CASES = [
  { label: 'intra-state (CGST + SGST)', stateCode: '33', isInterState: false },
  { label: 'inter-state (IGST)', stateCode: '27', isInterState: true },
] as const;

for (const stateCase of STATE_CASES) {
  test.describe(`Receipt for ${stateCase.label} sales order`, () => {
    async function arrangeInvoiceWithTaxCheck(api: Parameters<typeof createCustomer>[0], uid: (p: string) => string) {
      const customer = await createCustomer(api, uid('E2E StateCust'), uniqueMobile(), stateCase.stateCode);
      const invoice = await createSalesInvoice(api, customer);
      const detail = await api.get<any>(`/sales-invoice/${invoice.id}`);
      const items: any[] = detail.items ?? detail.invoiceItems ?? [];
      const cgst = items.reduce((s, x) => s + Number(x.cgstAmount ?? 0), 0);
      const sgst = items.reduce((s, x) => s + Number(x.sgstAmount ?? 0), 0);
      const igst = items.reduce((s, x) => s + Number(x.igstAmount ?? 0), 0);

      if (stateCase.isInterState) {
        expect(igst).toBeGreaterThan(0);
        expect(cgst).toBe(0);
        expect(sgst).toBe(0);
      } else {
        expect(cgst).toBeGreaterThan(0);
        expect(sgst).toBeGreaterThan(0);
        expect(igst).toBe(0);
      }

      return { customer, invoice };
    }

    test('settles via Cash receipt', async ({ page, api, uid }) => {
      const { customer, invoice } = await arrangeInvoiceWithTaxCheck(api, uid);
      const rp = new ReceiptPage(page);

      await rp.gotoNew();
      await rp.pickCustomer(customer.name);
      await rp.selectInvoice(invoice.invoiceNumber);
      await rp.fillPayment({ method: 'Cash' });

      const response = await rp.submitReceipt();
      expect(response.status()).toBe(201);
      await expect(rp.successAlert).toContainText('Payment recorded successfully');

      const created = await response.json();
      const persisted = await api.get(`/receipt/${created.id}`);
      expect(persisted).toMatchObject({
        status: 'ACTIVE',
        paymentMethod: 'Cash',
        receiptAmount: invoice.amountDue,
        customerId: customer.id,
      });

      const after = await api.get(`/sales-invoice/${invoice.id}`);
      expect(after.paymentStatus).toBe('PAID');
      expect(Number(after.amountDue)).toBe(0);
    });

    test('settles via Bank Transfer receipt', async ({ page, api, uid }) => {
      const { customer, invoice } = await arrangeInvoiceWithTaxCheck(api, uid);
      const bank = await activeBank(api);
      const reference = uid('NEFT');
      const rp = new ReceiptPage(page);

      await rp.gotoNew();
      await rp.pickCustomer(customer.name);
      await rp.selectInvoice(invoice.invoiceNumber);
      await rp.fillPayment({ method: 'Bank Transfer', reference, bank: bankOptionLabel(bank) });

      const response = await rp.submitReceipt();
      expect(response.status()).toBe(201);
      await expect(rp.successAlert).toContainText('Payment recorded successfully');

      const created = await response.json();
      const persisted = await api.get(`/receipt/${created.id}`);
      expect(persisted).toMatchObject({
        status: 'ACTIVE',
        paymentMethod: 'Bank Transfer',
        referenceNumber: reference,
        shopBankId: bank.id,
        receiptAmount: invoice.amountDue,
      });

      const after = await api.get(`/sales-invoice/${invoice.id}`);
      expect(after.paymentStatus).toBe('PAID');
      expect(Number(after.amountDue)).toBe(0);
    });

    test('settles via Cheque receipt', async ({ page, api, uid }) => {
      const { customer, invoice } = await arrangeInvoiceWithTaxCheck(api, uid);
      const rp = new ReceiptPage(page);

      await rp.gotoNew();
      await rp.pickCustomer(customer.name);
      await rp.selectInvoice(invoice.invoiceNumber);
      await rp.fillPayment({ method: 'Cheque', reference: uid('CHQ') });
      await page.locator('#chequeDate').fill(isoDate());
      const customerBank = page.locator('#customerBankId');
      if (await customerBank.isVisible()) {
        await customerBank.selectOption({ index: 1 });
      }

      const response = await rp.submitReceipt();
      expect(response.status()).toBe(201);
      await expect(rp.successAlert).toContainText('Payment recorded successfully');

      const created = await response.json();
      const persisted = await api.get(`/receipt/${created.id}`);
      expect(persisted).toMatchObject({
        status: 'ACTIVE',
        paymentMethod: 'Cheque',
        receiptAmount: invoice.amountDue,
        customerId: customer.id,
      });

      const after = await api.get(`/sales-invoice/${invoice.id}`);
      expect(after.paymentStatus).toBe('PAID');
      expect(Number(after.amountDue)).toBe(0);
    });
  });
}
