import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { hashPassword, verifyPassword } from '@/lib/password';
import { jsonError, parseJsonBody, withAuthenticatedSession } from '@/lib/routeHelpers';
import { changePasswordSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return withAuthenticatedSession(async (session) => {
    const raw = await parseJsonBody(req);
    const parsed = changePasswordSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || 'Invalid password input.', 400);
    }

    const owner = await prisma.owner.findUnique({
      where: { id: Number(session.sub) }
    });
    if (!owner) {
      return jsonError('Unauthorized', 401);
    }

    const matches = await verifyPassword(parsed.data.currentPassword, owner.passwordHash);
    if (!matches) {
      return jsonError('Current password is incorrect.', 400);
    }

    const passwordHash = await hashPassword(parsed.data.newPassword);
    await prisma.owner.update({
      where: { id: owner.id },
      data: { passwordHash }
    });

    return NextResponse.json({ ok: true });
  });
}
