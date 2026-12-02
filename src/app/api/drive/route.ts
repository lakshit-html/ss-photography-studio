import fs from 'fs';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdminFromRequest, writeAuditLog } from '@/lib/auth';
import { decryptSecret, encryptSecret } from '@/lib/crypto-vault';
import { createPendingDriveOAuth, generatePkcePair } from '@/lib/drive-oauth-state';
import { ensureLocalDriveOAuthListener } from '@/lib/drive-oauth-loopback';
import { DRIVE_SCOPE, GoogleDriveAdapter } from '@/lib/gdrive';
import { isValidDriveFileId } from '@/lib/paths';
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

function getDefaultClientId(): string {
  return (process.env.VOWLENS_GDRIVE_CLIENT_ID || process.env.GDRIVE_CLIENT_ID || '').trim();
}

function getDefaultClientSecret(): string {
  return (process.env.VOWLENS_GDRIVE_CLIENT_SECRET || process.env.GDRIVE_CLIENT_SECRET || '').trim();
}

export async function GET(req: NextRequest) {
  const session = await requireAdminFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [conn, storageCfg] = await Promise.all([
    prisma.googleDriveConnection.findUnique({
      where: { studioId: session.studioId },
      select: {
        id: true,
        studioId: true,
        accountEmail: true,
        accountName: true,
        rootFolderId: true,
        clientId: true,
        scope: true,
        status: true,
        storageQuotaTotalBytes: true,
        storageQuotaUsedBytes: true,
        lastCheckedAt: true,
        lastError: true,
      },
    }),
    prisma.storageConfiguration.findUnique({
      where: { studioId: session.studioId },
    }),
  ]);

  const hasAppOAuthDefaults = !!getDefaultClientId();
  const canConnect = hasAppOAuthDefaults || !!conn?.clientId;
  const health =
    conn?.status === 'CONNECTED' || (session.studioId === 'studio_default' && GoogleDriveAdapter.isConfigured())
      ? await GoogleDriveAdapter.checkHealth(session.studioId)
      : { connected: false, scope: DRIVE_SCOPE };

  return NextResponse.json({
    connection: conn
      ? {
          ...conn,
          storageQuotaTotalBytes: conn.storageQuotaTotalBytes ? Number(conn.storageQuotaTotalBytes) : null,
          storageQuotaUsedBytes: conn.storageQuotaUsedBytes ? Number(conn.storageQuotaUsedBytes) : null,
          hasClientSecretConfigured: !!(conn.clientId || hasAppOAuthDefaults),
        }
      : { status: 'DISCONNECTED', scope: DRIVE_SCOPE, hasClientSecretConfigured: hasAppOAuthDefaults },
    storageConfig: storageCfg,
    health,
    canConnect,
    hasAppOAuthDefaults,
  });
}

export async function POST(req: NextRequest) {
  const session = await requireAdminFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await req.json();
    const action = body?.action as string;

    if (action === 'TEST_CONNECTION') {
      const health = await GoogleDriveAdapter.checkHealth(session.studioId);
      return NextResponse.json({ success: health.connected, health });
    }

    if (action === 'DISCONNECT') {
      GoogleDriveAdapter.clearStudioCache(session.studioId);
      await prisma.googleDriveConnection.upsert({
        where: { studioId: session.studioId },
        update: {
          status: 'DISCONNECTED',
          encryptedRefreshToken: null,
          lastError: null,
        },
        create: {
          studioId: session.studioId,
          status: 'DISCONNECTED',
        },
      });
      await writeAuditLog({
        studioId: session.studioId,
        actorEmail: session.email,
        action: 'GDRIVE_DISCONNECTED',
      });
      writeDiagnosticLog('INFO', 'DRIVE', 'Google Drive disconnected by studio user', session.studioId);
      return NextResponse.json({ success: true, status: 'DISCONNECTED' });
    }

    if (action === 'CONFIGURE_FOLDER') {
      const rootFolderId = typeof body.rootFolderId === 'string' ? body.rootFolderId.trim() : '';
      if (rootFolderId && !isValidDriveFileId(rootFolderId)) {
        return NextResponse.json({ error: 'Invalid Google Drive Folder ID format.' }, { status: 400 });
      }
      await prisma.googleDriveConnection.upsert({
        where: { studioId: session.studioId },
        update: { rootFolderId: rootFolderId || null },
        create: { studioId: session.studioId, rootFolderId: rootFolderId || null, status: 'DISCONNECTED' },
      });
      GoogleDriveAdapter.clearStudioCache(session.studioId);
      return NextResponse.json({ success: true, rootFolderId: rootFolderId || null });
    }

    if (action === 'SET_SYNC_FOLDER') {
      const syncFolderDir = typeof body.syncFolderDir === 'string' ? body.syncFolderDir.trim() : '';
      if (syncFolderDir) {
        const resolved = path.resolve(syncFolderDir);
        const parsedRoot = path.parse(resolved).root;
        if (resolved === parsedRoot) {
          return NextResponse.json(
            { error: 'Please select a subfolder inside the drive rather than the entire root drive.' },
            { status: 400 }
          );
        }
        fs.mkdirSync(resolved, { recursive: true });
        await prisma.storageConfiguration.upsert({
          where: { studioId: session.studioId },
          update: { localOriginalsDir: resolved },
          create: { studioId: session.studioId, localOriginalsDir: resolved, provider: 'local' },
        });
        await writeAuditLog({
          studioId: session.studioId,
          actorEmail: session.email,
          action: 'SYNC_FOLDER_CONFIGURED',
          details: resolved,
        });
        return NextResponse.json({ success: true, syncFolderDir: resolved });
      }
      await prisma.storageConfiguration.upsert({
        where: { studioId: session.studioId },
        update: { localOriginalsDir: null },
        create: { studioId: session.studioId, localOriginalsDir: null, provider: 'local' },
      });
      return NextResponse.json({ success: true, syncFolderDir: null });
    }

    if (action === 'START_OAUTH') {
      const customClientId = typeof body.clientId === 'string' ? body.clientId.trim() : '';
      const customClientSecret = typeof body.clientSecret === 'string' ? body.clientSecret.trim() : '';
      const existing = await prisma.googleDriveConnection.findUnique({
        where: { studioId: session.studioId },
      });

      const clientId = customClientId || existing?.clientId || getDefaultClientId();
      if (!clientId) {
        return NextResponse.json(
          {
            error:
              'Direct Google Sign-In OAuth client is not configured yet. Configure VOWLENS_GDRIVE_CLIENT_ID (or enter a custom Google Client ID under Advanced).',
          },
          { status: 400 }
        );
      }

      const storedSecret = existing?.encryptedClientSecret ? decryptSecret(existing.encryptedClientSecret) : '';
      const clientSecret = customClientSecret || storedSecret || getDefaultClientSecret();

      if (customClientId) {
        await prisma.googleDriveConnection.upsert({
          where: { studioId: session.studioId },
          update: {
            clientId: customClientId,
            ...(customClientSecret ? { encryptedClientSecret: encryptSecret(customClientSecret) } : {}),
          },
          create: {
            studioId: session.studioId,
            clientId: customClientId,
            ...(customClientSecret ? { encryptedClientSecret: encryptSecret(customClientSecret) } : {}),
            status: 'DISCONNECTED',
          },
        });
      }

      const origin = getRequestOrigin(req);
      const isHostedCloud = Boolean(
        process.env.VERCEL ||
          process.env.RENDER ||
          process.env.FLY_APP_NAME ||
          process.env.RAILWAY_ENVIRONMENT ||
          process.env.KOYEB_APP_NAME
      );
      const configuredRedirectUri = (
        process.env.VOWLENS_GDRIVE_REDIRECT_URI ||
        process.env.GDRIVE_REDIRECT_URI ||
        ''
      ).trim();

      let redirectUri = `${origin}/api/drive/callback`;
      if (configuredRedirectUri) {
        redirectUri = configuredRedirectUri;
        if (!isHostedCloud) {
          try {
            const parsed = new URL(configuredRedirectUri);
            if (
              (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') &&
              parsed.origin !== origin
            ) {
              const relayPort = Number(parsed.port || 8085);
              await ensureLocalDriveOAuthListener(relayPort, parsed.pathname || '/oauth2callback');
            }
          } catch {
            // keep configuredRedirectUri
          }
        }
      } else if (!isHostedCloud) {
        // Default OAuth clients on Windows local/desktop setups register http://localhost:8085/oauth2callback
        // (works for both Web Application & Desktop Application OAuth clients across dynamic ports/tunnels).
        const loopbackReady = await ensureLocalDriveOAuthListener(8085, '/oauth2callback');
        if (loopbackReady) {
          redirectUri = 'http://localhost:8085/oauth2callback';
        }
      }

      const returnTo =
        typeof body.returnTo === 'string' && body.returnTo.startsWith('/admin')
          ? body.returnTo
          : '/admin/storage';

      const { codeVerifier, codeChallenge } = generatePkcePair();
      const state = createPendingDriveOAuth({
        studioId: session.studioId,
        actorEmail: session.email,
        clientId,
        clientSecret,
        redirectUri,
        codeVerifier,
        returnTo,
        returnOrigin: origin,
        isDesktop: Boolean(body.isDesktop),
      });

      const authUrl =
        'https://accounts.google.com/o/oauth2/v2/auth?' +
        new URLSearchParams({
          client_id: clientId,
          redirect_uri: redirectUri,
          response_type: 'code',
          scope: `${DRIVE_SCOPE} https://www.googleapis.com/auth/userinfo.email`,
          access_type: 'offline',
          prompt: 'consent',
          code_challenge: codeChallenge,
          code_challenge_method: 'S256',
          state,
        }).toString();

      const res = NextResponse.json({ success: true, authUrl, redirectUri });
      const cookiePayload = JSON.stringify({
        state,
        studioId: session.studioId,
        redirectUri,
        codeVerifier,
        returnTo,
      });
      res.cookies.set({
        name: 'vowlens_drive_oauth',
        value: encryptSecret(cookiePayload),
        httpOnly: true,
        secure: origin.startsWith('https://'),
        sameSite: 'lax',
        path: '/',
        maxAge: 600,
      });
      return res;
    }

    return NextResponse.json({ error: 'Unknown Google Drive action.' }, { status: 400 });
  } catch (err: any) {
    console.error('Drive control error:', err);
    return NextResponse.json({ error: err.message || 'Drive operation failed.' }, { status: 500 });
  }
}
