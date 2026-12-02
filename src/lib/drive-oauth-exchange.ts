import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { writeAuditLog } from '@/lib/auth';
import { decryptSecret, encryptSecret } from '@/lib/crypto-vault';
import { consumePendingDriveOAuth } from '@/lib/drive-oauth-state';
import { DRIVE_SCOPE, GoogleDriveAdapter } from '@/lib/gdrive';
import { writeDiagnosticLog } from '@/lib/logger';

export function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderDriveCompletionPage(ok: boolean, message: string): string {
  const title = ok ? 'Google Drive Connected' : 'Google Drive Connection Failed';
  const accent = ok ? '#C9A96E' : '#EF4444';
  return `<!DOCTYPE html>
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
}

export function buildDesktopCompletionHtml(ok: boolean, message: string): NextResponse {
  return new NextResponse(renderDriveCompletionPage(ok, message), {
    status: ok ? 200 : 400,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

export function sanitizeReturnPath(rawPath?: string): string {
  if (!rawPath || !rawPath.startsWith('/admin') || rawPath.startsWith('//')) {
    return '/admin/storage';
  }
  return rawPath;
}

export function sanitizeReturnOrigin(rawOrigin?: string): string | null {
  if (!rawOrigin) return null;
  try {
    const parsed = new URL(rawOrigin);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // ignore invalid origin
  }
  return null;
}

export interface CompleteDriveOAuthInput {
  stateParam: string;
  code: string;
  oauthErr: string;
  requestOrigin: string;
  session?: { studioId: string; email: string } | null;
  stateCookie?: string;
}

export interface CompleteDriveOAuthResult {
  ok: boolean;
  studioId: string;
  returnTo: string;
  returnOrigin: string | null;
  isDesktop: boolean;
  requiresLogin?: boolean;
  accountEmail?: string | null;
  message: string;
}

export async function completeDriveOAuthExchange(
  input: CompleteDriveOAuthInput
): Promise<CompleteDriveOAuthResult> {
  const { stateParam, code, oauthErr, requestOrigin, session, stateCookie } = input;
  const pending = consumePendingDriveOAuth(stateParam);

  let studioId = pending?.studioId || session?.studioId || '';
  let actorEmail = pending?.actorEmail || session?.email || 'studio';
  let returnTo = sanitizeReturnPath(pending?.returnTo);
  let returnOrigin = sanitizeReturnOrigin(pending?.returnOrigin);
  const isDesktop = !!pending?.isDesktop || !session;
  let redirectUri = pending?.redirectUri || `${requestOrigin}/api/drive/callback`;
  let codeVerifier = pending?.codeVerifier || '';
  let clientId = pending?.clientId || '';
  let clientSecret = pending?.clientSecret || '';

  if (!pending) {
    if (!session || !stateCookie) {
      return {
        ok: false,
        studioId,
        returnTo,
        returnOrigin,
        isDesktop,
        requiresLogin: !session && !stateCookie && !stateParam,
        message: 'OAuth session expired or invalid. Please click Sign in with Google again.',
      };
    }
    const parsedCookie = JSON.parse(decryptSecret(stateCookie));
    if (!stateParam || stateParam !== parsedCookie.state || parsedCookie.studioId !== session.studioId) {
      return {
        ok: false,
        studioId: session.studioId,
        returnTo,
        returnOrigin,
        isDesktop,
        message: 'OAuth state verification failed. Please retry from VowLens Studio.',
      };
    }
    studioId = session.studioId;
    actorEmail = session.email;
    returnTo = sanitizeReturnPath(parsedCookie.returnTo);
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
          tokenData.error ||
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

    return {
      ok: true,
      studioId,
      returnTo,
      returnOrigin,
      isDesktop: !!pending?.isDesktop,
      accountEmail: health.accountEmail || null,
      message: `Connected as ${health.accountEmail || 'your Google account'}. VowLens Studio will refresh automatically.`,
    };
  } catch (err: any) {
    const errMessage = err?.message || 'Could not link Google Drive.';
    writeDiagnosticLog('ERROR', 'DRIVE', `OAuth callback failed: ${errMessage}`, studioId);
    return {
      ok: false,
      studioId,
      returnTo,
      returnOrigin,
      isDesktop: !!pending?.isDesktop,
      message: errMessage,
    };
  }
}
