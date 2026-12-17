import { NextResponse } from 'next/server';
import { localDate, periodTotals } from '@/lib/calc';
import { prisma } from '@/lib/db';
import { jsonError, withAuthenticatedSession } from '@/lib/routeHelpers';
import { mapBill } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return withAuthenticatedSession(async () => {
    const url = new URL(req.url);
    const year = (url.searchParams.get('year') || localDate().slice(0, 4)).trim();
    if (!/^\d{4}$/.test(year)) {
      return jsonError('Year must be a 4-digit number.', 400);
    }

    const billRows = await prisma.bill.findMany({
      include: { items: { orderBy: { sortOrder: 'asc' } } },
      orderBy: [{ billDate: 'desc' }, { billNo: 'desc' }]
    });
    const bills = billRows.map(mapBill);

    const years = Array.from(
      new Set([localDate().slice(0, 4), ...bills.map((b) => b.date.slice(0, 4))])
    )
      .sort()
      .reverse();

    const grouped = new Map<string, typeof bills>();
    for (const bill of bills) {
      if (bill.date.startsWith(year)) {
        const month = bill.date.slice(0, 7);
        const list = grouped.get(month) ?? [];
        list.push(bill);
        grouped.set(month, list);
      }
    }

    const rows = Array.from(grouped.entries()).map(([key, list]) => ({
      key,
      ...periodTotals(list)
    }));

    return NextResponse.json({ year, years, rows });
  });
}
