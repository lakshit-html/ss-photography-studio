import { NextRequest, NextResponse } from 'next/server';

const COOKIE_NAME = 'vowlens_session';

function getRequestOrigin(req: NextRequest): string {
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || req.nextUrl.host;
  const protoHeader = req.headers.get('x-forwarded-proto');
  const proto = protoHeader
    ? protoHeader.split(',')[0].trim()
    : req.nextUrl.protocol.replace(':', '') || 'http';
  return `${proto}://${host}`;
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    pathname.startsWith('/admin') &&
    pathname !== '/admin/login' &&
    pathname !== '/admin/register'
  ) {
    const sessionCookie = req.cookies.get(COOKIE_NAME)?.value;
    if (!sessionCookie || sessionCookie.length < 20) {
      const origin = getRequestOrigin(req);
      const loginUrl = new URL('/admin/login', origin);
      loginUrl.searchParams.set('next', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  const res = NextResponse.next();
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('X-Frame-Options', 'SAMEORIGIN');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  return res;
}

export const config = {
  matcher: ['/admin/:path*', '/event/:path*', '/api/:path*'],
};
