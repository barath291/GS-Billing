import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { withAuthenticatedSession } from '@/lib/routeHelpers';
import { getWorkspaceSnapshot } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

export async function POST() {
  return withAuthenticatedSession(async () => {
    const snapshot = await prisma.$transaction(async (tx) => {
      await tx.bill.deleteMany({ where: { isSample: true } });

      const remainingBills = await tx.bill.findMany({
        select: { customerNameSnapshot: true }
      });
      const usedNames = new Set(
        remainingBills.map((b) => b.customerNameSnapshot.trim().toLowerCase())
      );

      const sampleCustomers = await tx.customer.findMany({
        where: { isSample: true },
        select: { id: true, name: true }
      });
      const unusedIds = sampleCustomers
        .filter((c) => !usedNames.has(c.name.trim().toLowerCase()))
        .map((c) => c.id);

      if (unusedIds.length > 0) {
        await tx.customer.deleteMany({ where: { id: { in: unusedIds } } });
      }

      await tx.settings.update({
        where: { id: 1 },
        data: { sampleActive: false }
      });

      return getWorkspaceSnapshot(tx);
    });

    return NextResponse.json(snapshot);
  });
}
