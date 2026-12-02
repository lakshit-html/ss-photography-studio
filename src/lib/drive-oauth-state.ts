import crypto from 'crypto';

export interface PendingDriveOAuth {
  state: string;
  studioId: string;
  actorEmail: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  codeVerifier: string;
  returnTo: string;
  returnOrigin?: string;
  isDesktop?: boolean;
  expiresAt: number;
}

const g = globalThis as unknown as {
  __vowlensPendingDriveOAuth?: Map<string, PendingDriveOAuth>;
};
const pendingOAuthMap: Map<string, PendingDriveOAuth> =
  g.__vowlensPendingDriveOAuth || (g.__vowlensPendingDriveOAuth = new Map());

function pruneExpired(now: number) {
  for (const [k, v] of Array.from(pendingOAuthMap.entries())) {
    if (v.expiresAt < now) {
      pendingOAuthMap.delete(k);
    }
  }
}

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
  return { codeVerifier, codeChallenge };
}

export function createPendingDriveOAuth(
  input: Omit<PendingDriveOAuth, 'state' | 'expiresAt'>
): string {
  const now = Date.now();
  pruneExpired(now);
  const state = crypto.randomBytes(24).toString('base64url');
  pendingOAuthMap.set(state, {
    ...input,
    state,
    expiresAt: now + 10 * 60 * 1000,
  });
  return state;
}

export function consumePendingDriveOAuth(state: string): PendingDriveOAuth | null {
  const now = Date.now();
  pruneExpired(now);
  if (!state) return null;
  const entry = pendingOAuthMap.get(state);
  if (!entry) return null;
  pendingOAuthMap.delete(state);
  if (entry.expiresAt < now) return null;
  return entry;
}
