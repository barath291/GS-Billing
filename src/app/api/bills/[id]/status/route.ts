import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import {
  jsonError,
  parseJsonBody,
  parsePositiveInt,
  withAuthenticatedSession
} from '@/lib/routeHelpers';
import { billStatusSchema } from '@/lib/validators';
import { mapBill } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, context: RouteContext) {
  return withAuthenticatedSession(async () => {
    const { id } = await context.params;
    const billNo = parsePositiveInt(id);
    if (!billNo) return jsonError('Invalid bill number.', 400);

    const raw = await parseJsonBody(req);
    const parsed = billStatusSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonError('Status transition must be Paid or Cancelled.', 400);
    }

    const txResult = await prisma.$transaction(async (tx) => {
      const existing = await tx.bill.findUnique({ where: { billNo } });
      if (!existing) {
        return { error: 'Bill not found.', status: 404 as const };
      }
      if (existing.status === 'Cancelled') {
        return { error: 'Cancelled bills cannot be modified.', status: 409 as const };
      }

      const updated = await tx.bill.update({
        where: { id: existing.id },
        data: { status: parsed.data.status },
        include: { items: { orderBy: { sortOrder: 'asc' } } }
      });

      return { bill: mapBill(updated) };
    });

    if ('error' in txResult) {
      return jsonError(txResult.error ?? 'Unable to update bill status.', txResult.status);
    }
    return NextResponse.json(txResult);
  });
}
