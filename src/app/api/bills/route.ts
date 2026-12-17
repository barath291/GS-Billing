import { NextResponse } from 'next/server';
import { calcBillTotals } from '@/lib/calc';
import { prisma } from '@/lib/db';
import { jsonError, parseJsonBody, withAuthenticatedSession } from '@/lib/routeHelpers';
import { billPayloadSchema } from '@/lib/validators';
import {
  ensureCustomerForBill,
  ensureSettingsRow,
  getMaxBillNo,
  mapBill,
  mapSettings
} from '@/lib/workspace';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return withAuthenticatedSession(async () => {
    const url = new URL(req.url);
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const status = url.searchParams.get('status') || 'All statuses';
    const start = url.searchParams.get('start') || '';
    const end = url.searchParams.get('end') || '';
    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(url.searchParams.get('limit') || '10', 10) || 10)
    );

    const allBills = await prisma.bill.findMany({
      include: { items: { orderBy: { sortOrder: 'asc' } } },
      orderBy: [{ billDate: 'desc' }, { billNo: 'desc' }]
    });

    const mapped = allBills.map(mapBill).filter((b) => {
      const hay = `${b.name} ${b.id} ${b.city}`.toLowerCase();
      return (
        (!q || hay.includes(q)) &&
        (status === 'All statuses' || b.status === status) &&
        (!start || b.date >= start) &&
        (!end || b.date <= end)
      );
    });

    const pages = Math.max(1, Math.ceil(mapped.length / limit));
    const safePage = Math.min(page, pages);
    const bills = mapped.slice((safePage - 1) * limit, safePage * limit);

    return NextResponse.json({ bills, total: mapped.length, page: safePage, pages });
  });
}

export async function POST(req: Request) {
  return withAuthenticatedSession(async () => {
    const raw = await parseJsonBody(req);
    const parsed = billPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || 'Invalid bill payload.', 400);
    }

    const data = parsed.data;
    const totals = calcBillTotals(data.rows, data.showGst);

    const result = await prisma.$transaction(async (tx) => {
      await ensureSettingsRow(tx);
      // Acquire a row-level write lock on singleton Settings row (works on both PostgreSQL and SQLite)
      await tx.settings.update({
        where: { id: 1 },
        data: { updatedAt: new Date() }
      });

      const settingsRow = await tx.settings.findUniqueOrThrow({ where: { id: 1 } });
      const maxBillNo = await getMaxBillNo(tx);
      const billNo = Math.max(settingsRow.nextBillNo, maxBillNo + 1);
      const issuer = mapSettings(settingsRow);

      const customer = await ensureCustomerForBill(tx, {
        name: data.name,
        city: data.city,
        gst: data.gst
      });

      const created = await tx.bill.create({
        data: {
          billNo,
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
          issuerJson: JSON.stringify(issuer),
          isSample: false,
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

      const updatedSettings = await tx.settings.update({
        where: { id: 1 },
        data: { nextBillNo: Math.max(settingsRow.nextBillNo, billNo + 1) }
      });

      return {
        bill: mapBill(created),
        customer,
        settings: mapSettings(updatedSettings)
      };
    });

    return NextResponse.json(result, { status: 201 });
  });
}
