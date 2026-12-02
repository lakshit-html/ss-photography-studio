import http from 'http';
import {
  completeDriveOAuthExchange,
  renderDriveCompletionPage,
} from '@/lib/drive-oauth-exchange';

interface LoopbackRelayState {
  server: http.Server | null;
  port: number | null;
  callbackPath: string;
  idleTimer: ReturnType<typeof setTimeout> | null;
}

const g = globalThis as unknown as {
  __vowlensDriveLoopbackRelay?: LoopbackRelayState;
};

const relayState: LoopbackRelayState =
  g.__vowlensDriveLoopbackRelay ||
  (g.__vowlensDriveLoopbackRelay = {
    server: null,
    port: null,
    callbackPath: '/oauth2callback',
    idleTimer: null,
  });

function stopRelayServer() {
  if (relayState.idleTimer) {
    clearTimeout(relayState.idleTimer);
    relayState.idleTimer = null;
  }
  if (relayState.server) {
    try {
      relayState.server.close();
    } catch {
      // ignore close errors
    }
    relayState.server = null;
    relayState.port = null;
  }
}

function resetIdleTimer() {
  if (relayState.idleTimer) {
    clearTimeout(relayState.idleTimer);
  }
  relayState.idleTimer = setTimeout(() => {
    stopRelayServer();
  }, 12 * 60 * 1000);
  if (typeof relayState.idleTimer.unref === 'function') {
    relayState.idleTimer.unref();
  }
}

/**
 * Starts a transient local OAuth loopback listener (default: http://localhost:8085/oauth2callback)
 * so Web App & Desktop OAuth clients configured with Google Cloud Console localhost loopback URIs
 * succeed seamlessly even when the user opens VowLens on another local port or tunnel domain.
 */
export async function ensureLocalDriveOAuthListener(
  port = 8085,
  callbackPath = '/oauth2callback'
): Promise<boolean> {
  if (relayState.server && relayState.port === port) {
    relayState.callbackPath = callbackPath;
    resetIdleTimer();
    return true;
  }

  if (relayState.server && relayState.port !== port) {
    stopRelayServer();
  }

  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', `http://localhost:${port}`);
        if (reqUrl.pathname !== relayState.callbackPath && reqUrl.pathname !== '/api/drive/callback') {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not Found');
          return;
        }

        const stateParam = reqUrl.searchParams.get('state') || '';
        const code = reqUrl.searchParams.get('code') || '';
        const oauthErr = reqUrl.searchParams.get('error') || '';

        const result = await completeDriveOAuthExchange({
          stateParam,
          code,
          oauthErr,
          requestOrigin: `http://localhost:${port}`,
        });

        // Redirect back to the caller web UI when possible; Desktop Electron renders completion HTML.
        if (!result.isDesktop && result.returnOrigin) {
          const target = new URL(result.returnTo, result.returnOrigin);
          if (result.ok) {
            target.searchParams.set('drive', 'connected');
          } else {
            target.searchParams.set('drive', 'error');
            target.searchParams.set('message', result.message);
          }
          res.writeHead(302, { Location: target.toString() });
          res.end();
        } else {
          res.writeHead(result.ok ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(renderDriveCompletionPage(result.ok, result.message));
        }

        // Close temporary relay shortly after response finishes if idle
        setTimeout(() => stopRelayServer(), 1500);
      } catch (err: any) {
        res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(renderDriveCompletionPage(false, err?.message || 'OAuth callback failed.'));
      }
    });

    server.once('error', () => {
      resolve(false);
    });

    // Listen without fixed IP so Windows resolves both localhost (::1) and 127.0.0.1
    server.listen(port, () => {
      relayState.server = server;
      relayState.port = port;
      relayState.callbackPath = callbackPath;
      resetIdleTimer();
      resolve(true);
    });
  });
}
