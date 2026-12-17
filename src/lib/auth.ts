import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

export const SESSION_COOKIE_NAME = 'gs_session';
const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60;

export interface SessionPayload {
  sub: string;
  username: string;
  lastActivity: number;
}

function getAuthSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('AUTH_SECRET environment variable must be set (at least 16 characters).');
    }
    return new TextEncoder().encode('dev-only-gs-transport-auth-secret-change-in-prod');
  }
  return new TextEncoder().encode(secret);
}

export function getInactivityTimeoutMs(): number {
  const minutes = Number(process.env.INACTIVITY_MINUTES || 30);
  const safeMinutes = Number.isFinite(minutes) && minutes > 0 ? minutes : 30;
  return safeMinutes * 60 * 1000;
}

export async function signSessionToken(payload: {
  userId: number;
  username: string;
  lastActivity?: number;
}): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  return new SignJWT({
    username: payload.username,
    lastActivity: payload.lastActivity ?? Date.now()
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(payload.userId))
    .setIssuedAt(nowSec)
    .setExpirationTime(nowSec + SEVEN_DAYS_SECONDS)
    .sign(getAuthSecret());
}

export async function verifySessionToken(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getAuthSecret(), {
      algorithms: ['HS256']
    });

    const sub = typeof payload.sub === 'string' ? payload.sub : '';
    const username = typeof payload.username === 'string' ? payload.username : '';
    const lastActivity = typeof payload.lastActivity === 'number' ? payload.lastActivity : 0;

    if (!sub || !username || !lastActivity) {
      return null;
    }

    if (Date.now() - lastActivity > getInactivityTimeoutMs()) {
      return null;
    }

    return { sub, username, lastActivity };
  } catch {
    return null;
  }
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: SEVEN_DAYS_SECONDS
  };
}

export function applySessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    ...getSessionCookieOptions(),
    maxAge: 0
  });
}

export async function requireSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}
