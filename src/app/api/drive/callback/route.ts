import { NextRequest, NextResponse } from 'next/server';
import { requireAdminFromRequest } from '@/lib/auth';
import {
  buildDesktopCompletionHtml,
  completeDriveOAuthExchange,
} from '@/lib/drive-oauth-exchange';

export const dynamic = 'force-dynamic';

function getRequestOrigin(req: NextRequest): string {
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || req.nextUrl.host;
  const protoHeader = req.headers.get('x-forwarded-proto');
  const proto = protoHeader
    ? protoHeader.split(',')[0].trim()
    : req.nextUrl.protocol.replace(':', '') || 'http';
  return `${proto}://${host}`;
}

export async function GET(req: NextRequest) {
  const origin = getRequestOrigin(req);
  const stateParam = req.nextUrl.searchParams.get('state') || '';
  const code = req.nextUrl.searchParams.get('code') || '';
  const oauthErr = req.nextUrl.searchParams.get('error') || '';
  const stateCookie = req.cookies.get('vowlens_drive_oauth')?.value || '';
  const session = await requireAdminFromRequest(req);

  const result = await completeDriveOAuthExchange({
    stateParam,
    code,
    oauthErr,
    requestOrigin: origin,
    session,
    stateCookie,
  });

  if (result.requiresLogin && !session) {
    return NextResponse.redirect(new URL('/admin/login', origin));
  }

  if (result.isDesktop || !session) {
    return buildDesktopCompletionHtml(result.ok, result.message);
  }

  const targetUrl = new URL(result.returnTo, origin);
  if (result.ok) {
    targetUrl.searchParams.set('drive', 'connected');
  } else {
    targetUrl.searchParams.set('drive', 'error');
    targetUrl.searchParams.set('message', result.message);
  }

  const res = NextResponse.redirect(targetUrl);
  res.cookies.delete('vowlens_drive_oauth');
  return res;
}
