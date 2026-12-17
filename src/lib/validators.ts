import { z } from 'zod';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PNG_DATA_URL_RE = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
const MAX_SIGNATURE_BYTES = 307_200; // 300 KB

function isValidIsoDate(val: string): boolean {
  if (!DATE_RE.test(val)) return false;
  const d = new Date(`${val}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(val);
}

const dateStringSchema = z
  .string()
  .trim()
  .refine(isValidIsoDate, 'Enter a valid date (YYYY-MM-DD).');

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required.').max(80),
  password: z.string().min(1, 'Password is required.').max(200)
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.').max(200),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .max(200)
});

export const billRowSchema = z.object({
  gcDate: dateStringSchema,
  gc: z.string().trim().min(1, 'G.C. note no. is required.').max(80),
  from: z.string().trim().min(1, 'From place is required.').max(80),
  to: z.string().trim().min(1, 'To place is required.').max(80),
  packs: z.string().trim().min(1, 'Packages field is required.').max(80),
  goods: z.string().trim().min(1, 'Particulars field is required.').max(80),
  weight: z.coerce
    .number()
    .finite()
    .positive('Weight must be greater than 0.')
    .max(9_999_999),
  rate: z.coerce
    .number()
    .finite()
    .positive('Rate must be greater than 0.')
    .max(9_999_999)
});

export const billPayloadSchema = z.object({
  date: dateStringSchema,
  name: z.string().trim().min(1, 'Enter a customer name.').max(100),
  city: z.string().trim().min(1, 'Enter a city.').max(80),
  gst: z.string().trim().max(15).optional().default(''),
  mode: z.enum(['Cheque / RTGS', 'Cash', 'UPI']),
  status: z.enum(['Unpaid', 'Paid']).default('Unpaid'),
  showGst: z.boolean().default(false),
  rows: z
    .array(billRowSchema)
    .min(1, 'At least 1 consignment row is required.')
    .max(20, 'Maximum 20 consignment rows per bill.')
});

export const billStatusSchema = z.object({
  status: z.enum(['Paid', 'Cancelled'])
});

export const customerPayloadSchema = z.object({
  name: z.string().trim().min(1, 'Enter a customer name.').max(100),
  city: z.string().trim().min(1, 'Enter a city.').max(80),
  gst: z.string().trim().max(15).optional().default(''),
  phone: z.string().trim().max(25).optional().default('')
});

export function buildSettingsSchema(minNextBillNo: number) {
  return z.object({
    name: z.string().trim().min(1, 'Company name is required.').max(180),
    address: z.string().trim().min(1, 'Address is required.').max(180),
    phones: z.string().trim().min(1, 'Phone numbers are required.').max(180),
    email: z.string().trim().min(1, 'Email is required.').max(180),
    gstin: z.string().trim().min(1, 'GSTIN is required.').max(180),
    pan: z.string().trim().min(1, 'PAN is required.').max(180),
    bank: z.string().trim().min(1, 'Bank and branch is required.').max(180),
    account: z.string().trim().min(1, 'Account number is required.').max(180),
    ifsc: z.string().trim().min(1, 'IFSC is required.').max(180),
    note: z.string().trim().min(1, 'GST note is required.').max(180),
    next: z.coerce
      .number()
      .int('Next bill number must be a whole number.')
      .min(minNextBillNo, `Next bill number must be at least ${minNextBillNo}.`)
      .max(999_999_999),
    showGst: z.boolean().default(false),
    signature: z
      .string()
      .trim()
      .default('')
      .refine((sig) => {
        if (!sig) return true;
        if (!PNG_DATA_URL_RE.test(sig)) return false;
        const base64 = sig.slice('data:image/png;base64,'.length);
        return Buffer.from(base64, 'base64').length <= MAX_SIGNATURE_BYTES;
      }, 'Signature must be a PNG image under 300 KB.')
  });
}
