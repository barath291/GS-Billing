import { NextResponse } from 'next/server';
import { generateBillPdf } from '@/lib/billPdf';
import { prisma } from '@/lib/db';
import { jsonError, parsePositiveInt, withAuthenticatedSession } from '@/lib/routeHelpers';
import { mapBill } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: Request, context: RouteContext) {
  return withAuthenticatedSession(async () => {
    const { id } = await context.params;
    const billNo = parsePositiveInt(id);
    if (!billNo) return jsonError('Invalid bill number.', 400);

    const record = await prisma.bill.findUnique({
      where: { billNo },
      include: { items: { orderBy: { sortOrder: 'asc' } } }
    });
    if (!record) return jsonError('Bill not found.', 404);

    const pdfBytes = await generateBillPdf(mapBill(record));

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="GS-Transport-Bill-${billNo}.pdf"`,
        'Cache-Control': 'no-store'
      }
    });
  });
}
