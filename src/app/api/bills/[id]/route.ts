import { NextResponse } from 'next/server';
import { calcBillTotals } from '@/lib/calc';
import { prisma } from '@/lib/db';
import {
  jsonError,
  parseJsonBody,
  parsePositiveInt,
  withAuthenticatedSession
} from '@/lib/routeHelpers';
import { billPayloadSchema } from '@/lib/validators';
import { ensureCustomerForBill, ensureSettingsRow, mapBill, mapSettings } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: Request, context: RouteContext) {
  return withAuthenticatedSession(async () => {
    const { id } = await context.params;
    const billNo = parsePositiveInt(id);
    if (!billNo) return jsonError('Invalid bill number.', 400);

    const bill = await prisma.bill.findUnique({
      where: { billNo },
      include: { items: { orderBy: { sortOrder: 'asc' } } }
    });
    if (!bill) return jsonError('Bill not found.', 404);

    return NextResponse.json({ bill: mapBill(bill) });
  });
}

export async function PUT(req: Request, context: RouteContext) {
  return withAuthenticatedSession(async () => {
    const { id } = await context.params;
    const billNo = parsePositiveInt(id);
    if (!billNo) return jsonError('Invalid bill number.', 400);

    const raw = await parseJsonBody(req);
    const parsed = billPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || 'Invalid bill payload.', 400);
    }

    const data = parsed.data;
    const totals = calcBillTotals(data.rows, data.showGst);

    const txResult = await prisma.$transaction(async (tx) => {
      const existing = await tx.bill.findUnique({ where: { billNo } });
      if (!existing) {
        return { error: 'Bill not found.', status: 404 as const };
      }
      if (existing.status === 'Cancelled') {
        return { error: 'This bill has been cancelled.', status: 409 as const };
      }

      const customer = await ensureCustomerForBill(tx, {
        name: data.name,
        city: data.city,
        gst: data.gst
      });

      await tx.billItem.deleteMany({ where: { billId: existing.id } });

      const updated = await tx.bill.update({
        where: { id: existing.id },
        data: {
          billDate: data.date,
          customerId: customer.id,
          customerNameSnapshot: data.name,
          customerCitySnapshot: data.city,
          partyGstSnapshot: data.gst,
          paymentMode: data.mode,
          status: data.status,
          showGst: data.showGst,
          totalWeightKg: totals.totalWeightKg,
          totalFreight: totals.totalFreight,
          amountInWords: totals.amountInWords,
          items: {
            create: data.rows.map((row, idx) => ({
              sortOrder: idx,
              gcDate: row.gcDate,
              gcNoteNo: row.gc,
              fromPlace: row.from,
              toPlace: row.to,
              packages: row.packs,
              particulars: row.goods,
              weightKg: row.weight,
              ratePerTon: row.rate,
              amount: totals.rowAmounts[idx]
            }))
          }
        },
        include: { items: { orderBy: { sortOrder: 'asc' } } }
      });

      const settingsRow = await ensureSettingsRow(tx);
      return {
        bill: mapBill(updated),
        customer,
        settings: mapSettings(settingsRow)
      };
    });

    if ('error' in txResult) {
      return jsonError(txResult.error ?? 'Unable to update bill.', txResult.status);
    }
    return NextResponse.json(txResult);
  });
}
