import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { requireSession, type SessionPayload } from './auth';

export function jsonError(message: string, status = 400): NextResponse {
  return NextResponse.json({ error: message }, { status });
}

export async function withAuthenticatedSession(
  handler: (session: SessionPayload) => Promise<NextResponse>
): Promise<NextResponse> {
  const session = await requireSession();
  if (!session) {
    return jsonError('Unauthorized', 401);
  }
  try {
    return await handler(session);
  } catch (err) {
    if (err instanceof ZodError) {
      return jsonError(err.issues[0]?.message || 'Validation failed.', 400);
    }
    console.error(err);
    return jsonError('Internal server error.', 500);
  }
}

export async function parseJsonBody<T = unknown>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}

export function parsePositiveInt(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return req.headers.get('x-real-ip') || 'unknown';
}
