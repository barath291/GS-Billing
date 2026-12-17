import type { Bill, BillItem, Customer, Prisma, Settings } from '@prisma/client';
import { DEFAULT_COMPANY } from './calc';
import { prisma } from './db';

type DbClient = Prisma.TransactionClient | typeof prisma;

export interface FrontendSettings {
  name: string;
  address: string;
  phones: string;
  email: string;
  gstin: string;
  pan: string;
  bank: string;
  account: string;
  ifsc: string;
  note: string;
  next: number;
  showGst: boolean;
  signature: string;
}

export interface FrontendCustomer {
  id: number;
  name: string;
  city: string;
  gst: string;
  phone: string;
}

export interface FrontendBillRow {
  gcDate: string;
  gc: string;
  from: string;
  to: string;
  packs: string;
  goods: string;
  weight: number;
  rate: number;
}

export interface FrontendBill {
  id: number;
  date: string;
  name: string;
  city: string;
  gst: string;
  mode: string;
  status: 'Unpaid' | 'Paid' | 'Cancelled';
  showGst: boolean;
  rows: FrontendBillRow[];
  issuer: FrontendSettings;
}

export function mapSettings(row: Settings): FrontendSettings {
  return {
    name: row.companyName,
    address: row.address,
    phones: row.phones,
    email: row.email,
    gstin: row.gstin,
    pan: row.pan,
    bank: row.bankName,
    account: row.accountNo,
    ifsc: row.ifsc,
    note: row.noteText,
    next: row.nextBillNo,
    showGst: row.showGst,
    signature: row.signatureImage || ''
  };
}

export function mapCustomer(row: Customer): FrontendCustomer {
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    gst: row.gstNo || '',
    phone: row.phone || ''
  };
}

export function mapBill(bill: Bill & { items: BillItem[] }): FrontendBill {
  let issuer: FrontendSettings = { ...DEFAULT_COMPANY };
  try {
    issuer = JSON.parse(bill.issuerJson) as FrontendSettings;
  } catch {
    // Fallback to default company settings
  }

  return {
    id: bill.billNo,
    date: bill.billDate,
    name: bill.customerNameSnapshot,
    city: bill.customerCitySnapshot,
    gst: bill.partyGstSnapshot || '',
    mode: bill.paymentMode,
    status: bill.status,
    showGst: bill.showGst,
    rows: bill.items
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((item) => ({
        gcDate: item.gcDate,
        gc: item.gcNoteNo,
        from: item.fromPlace,
        to: item.toPlace,
        packs: item.packages,
        goods: item.particulars,
        weight: Number(item.weightKg),
        rate: Number(item.ratePerTon)
      })),
    issuer
  };
}

export async function ensureSettingsRow(db: DbClient = prisma): Promise<Settings> {
  return db.settings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      companyName: DEFAULT_COMPANY.name,
      address: DEFAULT_COMPANY.address,
      phones: DEFAULT_COMPANY.phones,
      email: DEFAULT_COMPANY.email,
      gstin: DEFAULT_COMPANY.gstin,
      pan: DEFAULT_COMPANY.pan,
      bankName: DEFAULT_COMPANY.bank,
      accountNo: DEFAULT_COMPANY.account,
      ifsc: DEFAULT_COMPANY.ifsc,
      signatureImage: DEFAULT_COMPANY.signature,
      nextBillNo: DEFAULT_COMPANY.next,
      showGst: DEFAULT_COMPANY.showGst,
      noteText: DEFAULT_COMPANY.note,
      sampleActive: false
    }
  });
}

export async function getMaxBillNo(db: DbClient = prisma): Promise<number> {
  const agg = await db.bill.aggregate({ _max: { billNo: true } });
  return agg._max.billNo ?? 0;
}

export async function ensureCustomerForBill(
  db: DbClient,
  input: { name: string; city: string; gst: string }
): Promise<FrontendCustomer> {
  const targetName = input.name.trim().toLowerCase();
  const targetCity = input.city.trim().toLowerCase();
  const customers = await db.customer.findMany();
  const existing = customers.find(
    (c) => c.name.trim().toLowerCase() === targetName && c.city.trim().toLowerCase() === targetCity
  );

  if (existing) {
    return mapCustomer(existing);
  }

  const created = await db.customer.create({
    data: {
      name: input.name,
      city: input.city,
      gstNo: input.gst || '',
      phone: '',
      isSample: false
    }
  });
  return mapCustomer(created);
}

export async function getWorkspaceSnapshot(db: DbClient = prisma) {
  const settingsRow = await ensureSettingsRow(db);
  const [customers, bills] = await Promise.all([
    db.customer.findMany({ orderBy: { id: 'asc' } }),
    db.bill.findMany({
      include: { items: { orderBy: { sortOrder: 'asc' } } },
      orderBy: [{ billDate: 'desc' }, { billNo: 'desc' }]
    })
  ]);

  return {
    customers: customers.map(mapCustomer),
    bills: bills.map(mapBill),
    settings: mapSettings(settingsRow),
    sample: settingsRow.sampleActive
  };
}
