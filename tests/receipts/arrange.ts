import { expect } from '@playwright/test';

import type { ApiClient } from '../../support/api-client';
import { isoDate } from '../../support/data';

export interface ArrangedCustomer {
  id: string;
  name: string;
  addressId: string;
}

export interface ArrangedSalesInvoice {
  id: string;
  invoiceNumber: string;
  grandTotal: number;
  amountDue: number;
}

export async function createCustomer(
  api: ApiClient,
  name: string,
  mobile: string,
  state = '33',
): Promise<ArrangedCustomer> {
  const address = (addressType: string) => ({
    addressType,
    addressLine1: 'E2E Street',
    city: state === '33' ? 'Chennai' : 'Mumbai',
    state,
    pincode: state === '33' ? '600001' : '400001',
  });
  const groups = await api.get('/freight/business-groups');
  const list = Array.isArray(groups) ? groups : (groups.items ?? groups.data ?? groups.groups ?? []);
  const data = {
    businessGroupId: list[0].id,
    customerType: 'individual',
    name,
    mobileNumber: mobile,
    addresses: [address('billing'), address('shipping')],
  };
  // Concurrent customer creates hit a unique-key race in the API (409); retry (see bug report).
  let c: any;
  for (let attempt = 1; ; attempt += 1) {
    const res = await api.raw().post('/customer', { data });
    if (res.status() === 409 && attempt < 6) {
      continue;
    }
    expect(res.ok(), `POST /customer -> ${res.status()} ${await res.text()}`).toBeTruthy();
    c = await res.json();
    break;
  }
  const full = await api.get(`/customer/${c.id}`);
  const shipping = (full.addresses ?? []).find((a: any) => a.addressType === 'shipping') ?? full.addresses?.[0];
  return { id: c.id, name, addressId: shipping.id };
}

/** Confirmed sales order -> sales invoice for one product. */
export async function createSalesInvoice(
  api: ApiClient,
  customer: ArrangedCustomer,
  quantity = 2,
): Promise<ArrangedSalesInvoice> {
  // Specs receive/allocate up to ₹1,000 and expect part-payments, so the invoice must be well above that
  // whatever the environment's prices are: size the quantity from the product's rate.
  const products = await api.get('/product/list', { page: 1, limit: 50 });
  // Only products whose stock covers the needed quantity qualify; take the one with the most headroom,
  // since parallel specs draw down the same shared stock.
  const need = (x: any) => Math.max(quantity, Math.ceil(2500 / Number(x.saleRate)));
  const stockOf = (x: any) => Number(x.inventory?.stockQuantity ?? 0);
  const product = products.products
    .filter((x: any) => x.isActive && Number(x.saleRate) > 0 && stockOf(x) >= need(x))
    .sort((a: any, b: any) => stockOf(b) / need(b) - stockOf(a) / need(a))[0];
  if (!product) {
    throw new Error('No active product has enough stock for a ₹2,500 invoice');
  }
  const productId = product.id as string;
  quantity = need(product);
  const order = await api.post('/order', {
    customerId: customer.id,
    shippingAddressId: customer.addressId,
    orderItems: [{ productId, quantity }],
    notes: 'E2E arranged order',
    deliveryDate: isoDate(1),
    orderType: 'REGULAR',
  });
  const confirmed = await api.patch(`/order/${order.id}/confirm`, {});
  const invoiceId = (confirmed.salesInvoiceId ?? confirmed.invoiceId ?? confirmed.id) as string;
  return getSalesInvoice(api, invoiceId);
}

export async function getSalesInvoice(api: ApiClient, id: string): Promise<ArrangedSalesInvoice> {
  const inv = await api.get(`/sales-invoice/${id}`);
  return {
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    grandTotal: Number(inv.grandTotal),
    amountDue: Number(inv.amountDue ?? inv.grandTotal),
  };
}

export async function waitForInvoicePosted(api: ApiClient, invoiceId: string): Promise<void> {
  await expect.poll(async () => (await getSalesInvoice(api, invoiceId)).amountDue, { timeout: 30_000 }).toBeGreaterThan(0);
}

/** A bank-only helper: the primary active company bank. */
export async function activeBank(api: ApiClient): Promise<{ id: string; bankName: string; accountNumber: string }> {
  const banks = await api.get<any[]>('/company/banks');
  const bank = banks.find((b) => b.isActive && b.isPrimary) ?? banks.find((b) => b.isActive);
  if (!bank) {
    throw new Error('No active company bank configured');
  }
  return bank;
}

export function bankOptionLabel(bank: { bankName: string; accountNumber: string }): string {
  return `${bank.bankName} ···${bank.accountNumber.slice(-4)}`;
}

/** Creates a receipt through the API, retrying if a concurrent create takes the same receipt number (409). */
export async function createReceipt(
  api: ApiClient,
  opts: { customerId: string; invoiceId: string; amount: number; method?: string; reference?: string; bankId?: string },
) {
  const method = opts.method ?? 'Cash';
  const data = {
    customerId: opts.customerId,
    // A full ISO timestamp makes the API answer 500 (see bug report); the UI sends a plain date.
    receiptDate: isoDate(),
    paymentMethod: method,
    ...(method === 'Cheque' ? { chequeDate: isoDate() } : {}),
    referenceNumber: opts.reference,
    shopBankId: opts.bankId ?? (await activeBank(api)).id,
    allocations: [{ salesInvoiceId: opts.invoiceId, amount: opts.amount }],
  };
  for (let attempt = 1; ; attempt += 1) {
    const res = await api.raw().post('/receipt', { data });
    if (res.status() === 409 && attempt < 5) {
      continue;
    }
    expect(res.ok(), `POST /receipt -> ${res.status()} ${await res.text()}`).toBeTruthy();
    return res.json();
  }
}

/** Unique 10-digit mobile number for a new customer. */
export function uniqueMobile(): string {
  return `9${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`;
}

export interface TripManifestInput {
  customerId: string;
  customerName: string;
  invoiceId: string;
  invoiceNumber: string;
  totalAmount: number;
  outstanding: number;
}

/** Creates a trip for the given invoices and marks all deliveries complete (collect_later) so Trip Receipt can settle them. */
export async function createCompletedTrip(
  api: ApiClient,
  items: TripManifestInput[],
): Promise<{ id: string; tripNumber: string; driverName: string }> {
  const driversRes = await api.get<any>('/drivers/list', { page: 1, limit: 50 });
  const drivers = Array.isArray(driversRes) ? driversRes : (driversRes.drivers ?? driversRes.items ?? driversRes.data ?? []);
  const driver = drivers.find((d: any) => d.status === 'ACTIVE' || d.isActive);
  expect(driver, 'dev DB needs an active driver').toBeTruthy();

  const trucksRes = await api.get<any>('/trips/trucks/available');
  const trucks = Array.isArray(trucksRes) ? trucksRes : (trucksRes.trucks ?? trucksRes.items ?? trucksRes.data ?? []);
  const truck = trucks.find((t: any) => t.status === 'AVAILABLE') ?? trucks[0];
  expect(truck, 'dev DB needs an available truck').toBeTruthy();

  const byCustomer = new Map<string, TripManifestInput[]>();
  for (const item of items) {
    const list = byCustomer.get(item.customerId) ?? [];
    list.push(item);
    byCustomer.set(item.customerId, list);
  }

  const today = isoDate();
  const customers = Array.from(byCustomer.entries()).map(([customerId, invs]) => ({
    customerId,
    customerName: invs[0]!.customerName,
    overallOutstanding: invs.reduce((sum, inv) => sum + inv.outstanding, 0),
    oldOutstandingAmount: 0,
    invoices: invs.map((inv) => ({
      invoiceId: inv.invoiceId,
      invoiceNumber: inv.invoiceNumber,
      invoiceDate: today,
      totalAmount: inv.totalAmount,
      outstanding: inv.outstanding,
    })),
  }));

  const trip = await api.post<any>('/trips', {
    driverId: driver.id,
    driverName: driver.name,
    truckId: truck.id,
    vehicleNumber: truck.vehicleNumber,
    tripDate: today,
    customers,
  });

  await api.post('/trips/complete', {
    tripId: trip.id,
    deliveryData: items.map((inv) => ({
      invoiceId: inv.invoiceId,
      customerId: inv.customerId,
      isDelivered: true,
      cashAmount: 0,
      chequeAmount: 0,
      onlineAmount: 0,
    })),
  });

  return { id: trip.id, tripNumber: trip.tripNumber, driverName: driver.name };
}

export interface ArrangedDebitNote {
  id: string;
  noteNumber: string;
  grandTotal: number;
}

/** A standalone (no parent invoice) sales debit note for an extra charge, approved so it becomes payable. */
export async function createApprovedSalesDebitNote(
  api: ApiClient,
  customer: ArrangedCustomer,
  description: string,
  unitPrice = 1000,
): Promise<ArrangedDebitNote> {
  const products = await api.get('/product/list', { page: 1, limit: 50 });
  const product = products.products.find((x: any) => x.isActive);
  if (!product) {
    throw new Error('No active product to hang the debit note charge on');
  }
  const created = await api.post('/credit-debit-notes/debit', {
    noteType: 'DEBIT_NOTE',
    noteContext: 'sales',
    customerId: customer.id,
    noteDate: isoDate(),
    reason: 'Additional Freight Charges',
    description,
    items: [
      {
        productId: product.id,
        chargeDescription: description,
        originalQuantity: 1,
        adjustedQuantity: 1,
        unitPrice,
        gstRate: 18,
        hsnCode: product.hsnCode ?? '9965',
      },
    ],
  });
  await api.patch(`/credit-debit-notes/${created.id}/approve`, {});
  const note = await api.get(`/credit-debit-notes/${created.id}`);
  return { id: note.id, noteNumber: note.noteNumber, grandTotal: Number(note.grandTotal ?? note.totalAmount) };
}

/** The debit note's row in the customer's pending list (GET /sales-invoice/pending/:customerId). */
export async function pendingItem(api: ApiClient, customerId: string, id: string) {
  const res = await api.get(`/sales-invoice/pending/${customerId}`);
  return (res.pendingInvoices ?? []).find((p: any) => p.id === id);
}
