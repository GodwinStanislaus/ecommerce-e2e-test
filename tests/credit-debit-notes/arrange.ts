/** API-side arrangement for note settlement specs (open credit notes, purchase debit notes, refunds). */
import { expect } from '@playwright/test';

import type { ApiClient } from '../../support/api-client';
import { isoDate } from '../../support/data';
import { activeBank, createPurchaseInvoice, createSupplier, type ArrangedSupplier } from '../payments/arrange';
import {
  createCustomer,
  createReceipt,
  createSalesInvoice,
  uniqueMobile,
  waitForInvoicePosted,
  type ArrangedCustomer,
} from '../receipts/arrange';

export { activeBank, createPurchaseInvoice, createSupplier };

export interface ArrangedNote {
  id: string;
  noteNumber: string;
  /** What is still open on the note (sales credit note: remainingBalance; purchase debit note: amountDue). */
  open: number;
  grandTotal: number;
}

/** The amount as the UI prints it (Angular `number:'1.2-2'`, en-US). */
export function inr(value: number): string {
  return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

async function firstProduct(api: ApiClient) {
  const products = await api.get('/product/list', { page: 1, limit: 50 });
  const product = products.products.find((x: any) => x.isActive);
  if (!product) {
    throw new Error('No active product to hang the note charge on');
  }
  return product;
}

async function readPurchaseDebitNote(api: ApiClient, id: string): Promise<ArrangedNote> {
  const note = await api.get(`/credit-debit-notes/${id}`);
  return {
    id: note.id,
    noteNumber: note.noteNumber,
    open: Number(note.amountDue ?? 0),
    grandTotal: Number(note.grandTotal ?? 0),
  };
}

/**
 * An approved purchase debit note (our note to the supplier). Without `purchaseInvoiceId` it is a note
 * with no bill, so the whole amount stays open as a credit.
 */
export async function createApprovedPurchaseDebitNote(
  api: ApiClient,
  supplierId: string,
  description: string,
  opts: { unitPrice?: number; purchaseInvoiceId?: string } = {},
): Promise<ArrangedNote> {
  const product = await firstProduct(api);
  const created = await api.post('/credit-debit-notes/debit', {
    noteType: 'DEBIT_NOTE',
    noteContext: 'purchase',
    supplierId,
    ...(opts.purchaseInvoiceId ? { purchaseInvoiceId: opts.purchaseInvoiceId } : {}),
    noteDate: isoDate(),
    reason: 'Rate Difference',
    description,
    items: [
      {
        productId: product.id,
        chargeDescription: description,
        originalQuantity: 1,
        adjustedQuantity: 1,
        unitPrice: opts.unitPrice ?? 200,
        gstRate: 18,
        // Without a line type the API treats the line as goods sent back and takes them out of shared stock.
        lineType: 'PRICE_CORRECTION',
        hsnCode: product.hsnCode ?? '9965',
      },
    ],
  });
  await api.patch(`/credit-debit-notes/${created.id}/approve`, {});
  await expect
    .poll(async () => (await readPurchaseDebitNote(api, created.id)).open, { message: 'debit note open amount', timeout: 30_000 })
    .toBeGreaterThan(0);
  return readPurchaseDebitNote(api, created.id);
}

/** A supplier with one unpaid bill and one approved debit note that has no bill. */
export async function createSupplierWithBillAndNote(api: ApiClient, uid: (prefix?: string) => string) {
  const supplier: ArrangedSupplier = await createSupplier(api, uid('E2E Note Sup'));
  const bill = await createPurchaseInvoice(api, supplier.id, uid('NB'));
  const note = await createApprovedPurchaseDebitNote(api, supplier.id, uid('pdn'));
  return { supplier, bill, note };
}

/**
 * An approved sales credit note with its whole amount still open: the customer's invoice is paid in
 * full first, so the note has nothing to be applied to automatically.
 */
export async function createOpenSalesCreditNote(
  api: ApiClient,
  uid: (prefix?: string) => string,
): Promise<{ customer: ArrangedCustomer; note: ArrangedNote }> {
  const customer = await createCustomer(api, uid('E2E Note Cust'), uniqueMobile());
  const invoice = await createSalesInvoice(api, customer);
  await waitForInvoicePosted(api, invoice.id);
  await createReceipt(api, { customerId: customer.id, invoiceId: invoice.id, amount: invoice.amountDue });

  const detail = await api.get(`/sales-invoice/${invoice.id}/for-note`);
  const item = detail.items[0];
  const created = await api.post('/credit-debit-notes/credit', {
    noteType: 'CREDIT_NOTE',
    salesInvoiceId: invoice.id,
    customerId: customer.id,
    noteDate: isoDate(),
    reason: 'Customer Return',
    description: uid('scn'),
    returnType: 'GOODS_RETURN',
    items: [
      {
        salesInvoiceItemId: item.id,
        productId: item.productId,
        originalQuantity: item.originalBilledQty,
        adjustedQuantity: 1,
        unitPrice: item.unitPrice,
        discountPercent: item.discountPercent || 0,
        gstRate: item.gstRate,
        lineType: 'GOODS_RETURN',
      },
    ],
    notes: '',
    includeFreightInCredit: false,
  });
  await api.patch(`/credit-debit-notes/${created.id}/approve`, {});
  const read = async (): Promise<ArrangedNote> => {
    const n = await api.get(`/credit-debit-notes/${created.id}`);
    return {
      id: n.id,
      noteNumber: n.noteNumber,
      open: Number(n.remainingBalance ?? 0),
      grandTotal: Number(n.grandTotal ?? 0),
    };
  };
  await expect.poll(async () => (await read()).open, { message: 'credit note open amount', timeout: 30_000 }).toBeGreaterThan(0);
  return { customer, note: await read() };
}

/** Records a refund against the note through the API (company bank unless Cash). */
export async function refundNote(api: ApiClient, noteId: string, amount: number, method = 'Bank Transfer') {
  return api.post(`/credit-debit-notes/${noteId}/refund`, {
    amount,
    paymentMethod: method,
    ...(method === 'Cash' ? {} : { bankAccountId: (await activeBank(api)).id }),
    reason: 'E2E refund',
  });
}

/** Current ledger balance of a supplier (positive: we owe them) or customer (positive: they owe us). */
export async function ledgerBalance(api: ApiClient, party: 'SUPPLIER' | 'CUSTOMER', id: string): Promise<number> {
  const path =
    party === 'SUPPLIER' ? `/supplier-ledger/supplier/${id}/balance` : `/customer-ledger/customer/${id}/balance`;
  const res = await api.get(path);
  return Number(res.balance);
}
