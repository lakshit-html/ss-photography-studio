import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdminFromRequest, writeAuditLog } from '@/lib/auth';
import { decryptSecret, encryptSecret } from '@/lib/crypto-vault';
import { consumePendingDriveOAuth } from '@/lib/drive-oauth-state';
import { DRIVE_SCOPE, GoogleDriveAdapter } from '@/lib/gdrive';
import { writeDiagnosticLog } from '@/lib/logger';

export const dynamic = 'force-dynamic';

function getRequestOrigin(req: NextRequest): string {
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || req.nextUrl.host;
  const protoHeader = req.headers.get('x-forwarded-proto');
  const proto = protoHeader
    ? protoHeader.split(',')[0].trim()
    : req.nextUrl.protocol.replace(':', '') || 'http';
  return `${proto}://${host}`;
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildDesktopCompletionHtml(ok: boolean, message: string): NextResponse {
  const title = ok ? 'Google Drive Connected' : 'Google Drive Connection Failed';
  const accent = ok ? '#C9A96E' : '#EF4444';
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>VowLens Studio — ${escapeHtml(title)}</title>
  <style>
    body {
      margin: 0; font-family: 'Segoe UI', system-ui, sans-serif;
      background: #10131C; color: #F5F1E8; min-height: 100vh;
      display: flex; align-items: center; justify-content: center; padding: 24px;
    }
    .card {
      max-width: 440px; width: 100%; background: #181C26;
      border: 1px solid ${accent}55; border-radius: 20px; padding: 32px; text-align: center;
    }
    h1 { font-family: Georgia, serif; font-size: 22px; margin: 0 0 10px; color: ${accent}; }
    p { font-size: 13px; color: #9CA3AF; line-height: 1.6; margin: 0 0 20px; }
    .pill {
      display: inline-block; padding: 8px 16px; border-radius: 10px;
      background: #C9A96E; color: #10131C; font-weight: 600; font-size: 12px;
      text-decoration: none;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(message)}</p>
    <p style="font-size:12px;color:#F5F1E8;">You may close this browser tab and return to <strong>VowLens Studio</strong>.</p>
    <script>setTimeout(() => { try { window.close(); } catch {} }, 1800);</script>
  </div>
</body>
</html>`;
  return new NextResponse(html, {
    status: ok ? 200 : 400,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

export async function GET(req: NextRequest) {
  const origin = getRequestOrigin(req);
  const stateParam = req.nextUrl.searchParams.get('state') || '';
  const code = req.nextUrl.searchParams.get('code') || '';
  const oauthErr = req.nextUrl.searchParams.get('error') || '';
  const stateCookie = req.cookies.get('vowlens_drive_oauth')?.value || '';

  const session = await requireAdminFromRequest(req);
  const pending = consumePendingDriveOAuth(stateParam);

  let studioId = pending?.studioId || session?.studioId || '';
  let actorEmail = pending?.actorEmail || session?.email || 'studio';
  let returnTo = pending?.returnTo || '/admin/storage';
  let redirectUri = pending?.redirectUri || `${origin}/api/drive/callback`;
  let codeVerifier = pending?.codeVerifier || '';
  let clientId = pending?.clientId || '';
  let clientSecret = pending?.clientSecret || '';

  if (!pending) {
    if (!session || !stateCookie) {
      return NextResponse.redirect(new URL('/admin/login', origin));
    }
    const parsedCookie = JSON.parse(decryptSecret(stateCookie));
    if (!stateParam || stateParam !== parsedCookie.state || parsedCookie.studioId !== session.studioId) {
      return buildDesktopCompletionHtml(false, 'OAuth state verification failed. Please retry from VowLens Studio.');
    }
    studioId = session.studioId;
    actorEmail = session.email;
    returnTo =
      typeof parsedCookie.returnTo === 'string' && parsedCookie.returnTo.startsWith('/admin')
        ? parsedCookie.returnTo
        : '/admin/storage';
    redirectUri = parsedCookie.redirectUri || redirectUri;
    codeVerifier = parsedCookie.codeVerifier || '';
  }

  try {
    if (oauthErr) {
      throw new Error(`Google authorization declined: ${oauthErr}`);
    }
    if (!code) {
      throw new Error('Authorization code missing from Google callback.');
    }

    if (!clientId) {
      const conn = await prisma.googleDriveConnection.findUnique({ where: { studioId } });
      clientId = (conn?.clientId || process.env.VOWLENS_GDRIVE_CLIENT_ID || process.env.GDRIVE_CLIENT_ID || '').trim();
      clientSecret = conn?.encryptedClientSecret
        ? decryptSecret(conn.encryptedClientSecret)
        : (process.env.VOWLENS_GDRIVE_CLIENT_SECRET || process.env.GDRIVE_CLIENT_SECRET || '').trim();
    }

    if (!clientId) {
      throw new Error('Google OAuth client ID is missing.');
    }

    const tokenParams = new URLSearchParams({
      code,
      client_id: clientId,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    });
    if (clientSecret) {
      tokenParams.set('client_secret', clientSecret);
    }
    if (codeVerifier) {
      tokenParams.set('code_verifier', codeVerifier);
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: tokenParams.toString(),
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.refresh_token) {
      throw new Error(
        tokenData.error_description ||
          'Failed to receive refresh token. Ensure Drive consent was approved.'
      );
    }

    await prisma.googleDriveConnection.upsert({
      where: { studioId },
      update: {
        clientId,
        encryptedRefreshToken: encryptSecret(tokenData.refresh_token),
        scope: DRIVE_SCOPE,
        status: 'CONNECTED',
        lastError: null,
      },
      create: {
        studioId,
        clientId,
        encryptedRefreshToken: encryptSecret(tokenData.refresh_token),
        scope: DRIVE_SCOPE,
        status: 'CONNECTED',
      },
    });

    GoogleDriveAdapter.clearStudioCache(studioId);
    const health = await GoogleDriveAdapter.checkHealth(studioId);

    await writeAuditLog({
      studioId,
      actorEmail,
      action: 'GDRIVE_CONNECTED',
      details: health.accountEmail || undefined,
    });
    writeDiagnosticLog('INFO', 'DRIVE', 'Studio Google Drive connected via OAuth2 + PKCE', studioId);

    // If opened from Chrome/Edge during Electron Desktop OAuth, show clean completion card
    if (!session) {
      return buildDesktopCompletionHtml(
        true,
        `Connected as ${health.accountEmail || 'your Google account'}. VowLens Studio will refresh automatically.`
      );
    }

    const okUrl = new URL(returnTo, origin);
    okUrl.searchParams.set('drive', 'connected');
    const res = NextResponse.redirect(okUrl);
    res.cookies.delete('vowlens_drive_oauth');
    return res;
  } catch (err: any) {
    writeDiagnosticLog('ERROR', 'DRIVE', `OAuth callback failed: ${err.message}`, studioId);
    if (!session) {
      return buildDesktopCompletionHtml(false, err.message || 'Could not link Google Drive.');
    }
    const errUrl = new URL(returnTo, origin);
    errUrl.searchParams.set('drive', 'error');
    errUrl.searchParams.set('message', err.message || 'OAuth failed');
    const res = NextResponse.redirect(errUrl);
    res.cookies.delete('vowlens_drive_oauth');
    return res;
  }
}
