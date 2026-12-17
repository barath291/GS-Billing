import { numberToIndianWords } from './numberToWords';

export const DEFAULT_COMPANY = {
  name: 'G.S. Transport',
  address: '219, Maruthu Pandiar Mettutheru, Sivakasi – 626 123',
  phones: '90926 00407, 97900 96474',
  email: 'gstransport22@gmail.com',
  gstin: '33CNZPB8411L1ZL',
  pan: 'CNZPB8411L',
  bank: 'TMB – Palaniandavarpuram_cy Branch, Sivakasi',
  account: '435150050800132',
  ifsc: 'TMBL0000435',
  note: 'GST @ 5% on freight will be payable by the party.',
  next: 1521,
  showGst: false,
  signature: ''
} as const;

export interface ConsignmentRowInput {
  gcDate: string;
  gc: string;
  from: string;
  to: string;
  packs: string;
  goods: string;
  weight: number;
  rate: number;
}

export interface BillTotals {
  rowAmounts: number[];
  totalWeightKg: number;
  totalFreight: number;
  gstAmount: number;
  totalPayable: number;
  amountInWords: string;
}

export function localDate(d = new Date()): string {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0')
  ].join('-');
}

export function dateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return localDate(d);
}

export function calcRowAmount(weightKg: number, ratePerTon: number): number {
  const w = Number(weightKg || 0);
  const r = Number(ratePerTon || 0);
  if (!Number.isFinite(w) || !Number.isFinite(r) || w <= 0 || r <= 0) {
    return 0;
  }
  return Math.round((w * r) / 1000);
}

export function calcBillTotals(
  rows: ReadonlyArray<Pick<ConsignmentRowInput, 'weight' | 'rate'>>,
  showGst = false
): BillTotals {
  const rowAmounts = rows.map((r) => calcRowAmount(r.weight, r.rate));
  const totalFreight = rowAmounts.reduce((sum, amt) => sum + amt, 0);
  const totalWeightKg = Number(
    rows.reduce((sum, r) => sum + Number(r.weight || 0), 0).toFixed(2)
  );
  const gstAmount = showGst ? Math.round(totalFreight * 0.05) : 0;
  const totalPayable = totalFreight + gstAmount;

  return {
    rowAmounts,
    totalWeightKg,
    totalFreight,
    gstAmount,
    totalPayable,
    amountInWords: numberToIndianWords(totalPayable)
  };
}

export function formatINR(value: number, digits = 2): string {
  return `₹${Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  })}`;
}

export interface PeriodBillLike {
  status: 'Unpaid' | 'Paid' | 'Cancelled';
  showGst: boolean;
  rows: ReadonlyArray<Pick<ConsignmentRowInput, 'weight' | 'rate'>>;
}

export function periodTotals(bills: ReadonlyArray<PeriodBillLike>) {
  return bills.reduce(
    (acc, bill) => {
      acc.count += 1;
      if (bill.status !== 'Cancelled') {
        const totals = calcBillTotals(bill.rows, bill.showGst);
        acc.freight += totals.totalFreight;
        if (bill.status === 'Paid') {
          acc.paid += totals.totalPayable;
        } else if (bill.status === 'Unpaid') {
          acc.unpaid += totals.totalPayable;
        }
      }
      return acc;
    },
    { count: 0, freight: 0, paid: 0, unpaid: 0 }
  );
}

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
