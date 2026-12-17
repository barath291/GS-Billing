import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { jsonError, parseJsonBody, withAuthenticatedSession } from '@/lib/routeHelpers';
import { customerPayloadSchema } from '@/lib/validators';
import { mapCustomer } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return withAuthenticatedSession(async () => {
    const url = new URL(req.url);
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();

    const rows = await prisma.customer.findMany({ orderBy: { id: 'asc' } });
    const customers = rows
      .map(mapCustomer)
      .filter((c) => !q || `${c.name} ${c.city}`.toLowerCase().includes(q));

    return NextResponse.json({ customers });
  });
}

export async function POST(req: Request) {
  return withAuthenticatedSession(async () => {
    const raw = await parseJsonBody(req);
    const parsed = customerPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || 'Invalid customer payload.', 400);
    }

    const created = await prisma.customer.create({
      data: {
        name: parsed.data.name,
        city: parsed.data.city,
        gstNo: parsed.data.gst,
        phone: parsed.data.phone,
        isSample: false
      }
    });

    return NextResponse.json({ customer: mapCustomer(created) }, { status: 201 });
  });
}
