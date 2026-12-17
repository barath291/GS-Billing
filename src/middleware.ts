import { NextRequest, NextResponse } from 'next/server';
import {
  SESSION_COOKIE_NAME,
  applySessionCookie,
  clearSessionCookie,
  signSessionToken,
  verifySessionToken
} from '@/lib/auth';

const PUBLIC_PATHS = new Set(['/login', '/api/auth/login', '/api/auth/logout', '/api/health']);

function isPublicStaticAsset(pathname: string): boolean {
  return (
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/css/') ||
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/js/') ||
    pathname === '/favicon.ico'
  );
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (isPublicStaticAsset(pathname)) {
    return NextResponse.next();
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  if (process.env.NODE_ENV !== 'production') {
    console.log(
      `[mw] ${req.method} ${pathname} host=${req.headers.get('host')} hasCookie=${Boolean(token)} session=${Boolean(session)}`
    );
  }

  if (PUBLIC_PATHS.has(pathname)) {
    if (pathname === '/login' && session) {
      return NextResponse.redirect(new URL('/', req.url));
    }
    return NextResponse.next();
  }

  if (!session) {
    if (pathname.startsWith('/api/')) {
      const res = NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      clearSessionCookie(res);
      return res;
    }
    const loginUrl = new URL('/login', req.url);
    const res = NextResponse.redirect(loginUrl);
    clearSessionCookie(res);
    return res;
  }

  // Sliding refresh of JWT & lastActivity on authenticated activity
  const refreshedToken = await signSessionToken({
    userId: Number(session.sub),
    username: session.username,
    lastActivity: Date.now()
  });

  const res = NextResponse.next();
  applySessionCookie(res, refreshedToken);
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)']
};
