import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import {
  jsonError,
  parseJsonBody,
  parsePositiveInt,
  withAuthenticatedSession
} from '@/lib/routeHelpers';
import { customerPayloadSchema } from '@/lib/validators';
import { mapCustomer } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

export async function PUT(req: Request, context: RouteContext) {
  return withAuthenticatedSession(async () => {
    const { id } = await context.params;
    const customerId = parsePositiveInt(id);
    if (!customerId) return jsonError('Invalid customer ID.', 400);

    const raw = await parseJsonBody(req);
    const parsed = customerPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || 'Invalid customer payload.', 400);
    }

    const existing = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!existing) return jsonError('Customer not found.', 404);

    const updated = await prisma.customer.update({
      where: { id: customerId },
      data: {
        name: parsed.data.name,
        city: parsed.data.city,
        gstNo: parsed.data.gst,
        phone: parsed.data.phone
      }
    });

    return NextResponse.json({ customer: mapCustomer(updated) });
  });
}
