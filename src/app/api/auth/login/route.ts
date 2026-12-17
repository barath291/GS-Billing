import { NextResponse } from 'next/server';
import { applySessionCookie, signSessionToken } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { verifyPassword } from '@/lib/password';
import { clearLoginFailures, checkLoginRateLimit, recordLoginFailure } from '@/lib/rateLimit';
import { getClientIp, jsonError, parseJsonBody } from '@/lib/routeHelpers';
import { loginSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const limit = checkLoginRateLimit(ip);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many failed login attempts. Try again later.' },
      {
        status: 429,
        headers: { 'Retry-After': String(limit.retryAfterSeconds) }
      }
    );
  }

  const raw = await parseJsonBody(req);
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) {
    recordLoginFailure(ip);
    return jsonError('Invalid username or password.', 401);
  }

  const owner = await prisma.owner.findUnique({
    where: { username: parsed.data.username }
  });

  if (!owner) {
    recordLoginFailure(ip);
    return jsonError('Invalid username or password.', 401);
  }

  const valid = await verifyPassword(parsed.data.password, owner.passwordHash);
  if (!valid) {
    const failure = recordLoginFailure(ip);
    if (failure.locked) {
      return NextResponse.json(
        { error: 'Too many failed login attempts. Try again later.' },
        {
          status: 429,
          headers: { 'Retry-After': String(failure.retryAfterSeconds) }
        }
      );
    }
    return jsonError('Invalid username or password.', 401);
  }

  clearLoginFailures(ip);
  const token = await signSessionToken({
    userId: owner.id,
    username: owner.username
  });

  const res = NextResponse.json({ ok: true, username: owner.username });
  applySessionCookie(res, token);
  return res;
}
