import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ ok: true, db: 'connected', service: 'gs-transport-freight-desk' });
  } catch {
    return NextResponse.json({ ok: false, db: 'disconnected' }, { status: 503 });
  }
}
