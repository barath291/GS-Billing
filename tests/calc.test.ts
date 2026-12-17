import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { generateBillPdf } from '../src/lib/billPdf';
import { DEFAULT_COMPANY, calcBillTotals, calcRowAmount, formatINR, periodTotals } from '../src/lib/calc';
import { numberToIndianWords } from '../src/lib/numberToWords';
import { checkLoginRateLimit, clearLoginFailures, recordLoginFailure } from '../src/lib/rateLimit';
import { billPayloadSchema } from '../src/lib/validators';

describe('calcRowAmount and calcBillTotals', () => {
  it('calculates 30014 kg at ₹3800/ton as ₹114,053', () => {
    expect(calcRowAmount(30014, 3800)).toBe(114053);

    const totals = calcBillTotals([{ weight: 30014, rate: 3800 }], false);
    expect(totals.totalFreight).toBe(114053);
    expect(totals.gstAmount).toBe(0);
    expect(totals.totalPayable).toBe(114053);
    expect(totals.amountInWords).toBe('Rupees One Lakh Fourteen Thousand Fifty Three Only');
    expect(formatINR(totals.totalPayable)).toBe('₹1,14,053.00');
  });

  it('handles zero, rounding edge cases, and optional 5% GST', () => {
    expect(calcRowAmount(0, 3800)).toBe(0);
    expect(calcRowAmount(1000, 0)).toBe(0);
    // 500 kg at ₹1001/ton = 500.5 -> rounds up to 501
    expect(calcRowAmount(500, 1001)).toBe(501);
    // 499 kg at ₹1000/ton = 499 -> 499
    expect(calcRowAmount(499, 1000)).toBe(499);

    const withGst = calcBillTotals([{ weight: 5000, rate: 3000 }], true);
    expect(withGst.totalFreight).toBe(15000);
    expect(withGst.gstAmount).toBe(750);
    expect(withGst.totalPayable).toBe(15750);
  });

  it('excludes cancelled bills from freight/paid/unpaid period totals', () => {
    const summary = periodTotals([
      { status: 'Paid', showGst: false, rows: [{ weight: 10000, rate: 2000 }] },
      { status: 'Unpaid', showGst: true, rows: [{ weight: 5000, rate: 2000 }] },
      { status: 'Cancelled', showGst: false, rows: [{ weight: 20000, rate: 5000 }] }
    ]);

    expect(summary).toEqual({
      count: 3,
      freight: 30000,
      paid: 20000,
      unpaid: 10500
    });
  });
});

describe('numberToIndianWords', () => {
  it('formats key Indian numbering boundaries accurately', () => {
    expect(numberToIndianWords(0)).toBe('Rupees Zero Only');
    expect(numberToIndianWords(99999)).toBe('Rupees Ninety Nine Thousand Nine Hundred Ninety Nine Only');
    expect(numberToIndianWords(100000)).toBe('Rupees One Lakh Only');
    expect(numberToIndianWords(114053)).toBe('Rupees One Lakh Fourteen Thousand Fifty Three Only');
    expect(numberToIndianWords(12345678)).toBe(
      'Rupees One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight Only'
    );
  });
});

describe('rate limiter and Zod bill validation', () => {
  it('locks login after 5 consecutive failures and resets on clear', () => {
    const ip = '203.0.113.10';
    const base = 1_700_000_000_000;
    clearLoginFailures(ip);

    for (let i = 0; i < 4; i++) {
      expect(checkLoginRateLimit(ip, base + i * 1000).allowed).toBe(true);
      expect(recordLoginFailure(ip, base + i * 1000).locked).toBe(false);
    }

    const fifth = recordLoginFailure(ip, base + 5000);
    expect(fifth.locked).toBe(true);
    expect(checkLoginRateLimit(ip, base + 6000).allowed).toBe(false);
    // Unlocks after 15 minutes
    expect(checkLoginRateLimit(ip, base + 5000 + 15 * 60 * 1000 + 1).allowed).toBe(true);
  });

  it('rejects empty consignments or invalid dates in billPayloadSchema', () => {
    const invalid = billPayloadSchema.safeParse({
      date: '2026-02-30',
      name: 'Test Customer',
      city: 'Chennai',
      mode: 'UPI',
      status: 'Unpaid',
      showGst: false,
      rows: []
    });
    expect(invalid.success).toBe(false);
  });
});

describe('generateBillPdf', () => {
  it('generates a 1-page A4 PDF for <= 8 rows and 2-page PDF for 10 rows', async () => {
    const baseRow = {
      gcDate: '2026-12-17',
      gc: '8090',
      from: 'Sivakasi',
      to: 'Salem',
      packs: '20 Bundles',
      goods: 'Art Paper',
      weight: 30014,
      rate: 3800
    };

    const singlePdf = await generateBillPdf({
      id: 1521,
      date: '2026-12-17',
      name: 'Sakthi Industries',
      city: 'Salem',
      gst: '7894651223987',
      mode: 'Cheque / RTGS',
      status: 'Unpaid',
      showGst: false,
      rows: [baseRow],
      issuer: { ...DEFAULT_COMPANY }
    });
    expect(Buffer.from(singlePdf).subarray(0, 7).toString('ascii')).toBe('%PDF-1.');
    const singleDoc = await PDFDocument.load(singlePdf);
    expect(singleDoc.getPageCount()).toBe(1);

    const multiPdf = await generateBillPdf({
      id: 1522,
      date: '2026-12-17',
      name: 'Sakthi Industries',
      city: 'Salem',
      gst: '',
      mode: 'UPI',
      status: 'Cancelled',
      showGst: true,
      rows: Array.from({ length: 10 }, (_, idx) => ({ ...baseRow, gc: String(8100 + idx) })),
      issuer: { ...DEFAULT_COMPANY }
    });
    const multiDoc = await PDFDocument.load(multiPdf);
    expect(multiDoc.getPageCount()).toBe(2);
  });
});
