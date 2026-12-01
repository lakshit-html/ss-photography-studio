import crypto from 'crypto';

/**
 * Ed25519 public verification key ONLY.
 * The private signing key NEVER ships inside VowLens client/desktop code.
 */
const DEFAULT_PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAn3jXei4S3oOiiJn7V0UN0JCICAdBN0SRTz7o0eKQxsA=
-----END PUBLIC KEY-----`;

export type LicenseType = 'TRIAL' | 'STANDARD' | 'LIFETIME' | 'REVOKED';
export type LicenseStatus = 'ACTIVE' | 'GRACE' | 'EXPIRED' | 'REVOKED' | 'INVALID' | 'UNACTIVATED';

export interface LicensePayload {
  licenseId: string;
  studioName: string;
  email: string;
  licenseType: LicenseType;
  maxMajorVersion: number;
  issuedAt: string;
  expiresAt: string | null;
  graceDays: number;
}

export interface VerifiedLicenseResult {
  valid: boolean;
  status: LicenseStatus;
  reason?: string;
  payload?: LicensePayload;
  signature?: string;
  daysRemaining?: number | null;
}

const APP_MAJOR_VERSION = 1;

function getPublicKeyPem(): string {
  const envKey = (process.env.VOWLENS_LICENSE_PUBLIC_KEY || '').trim();
  if (envKey && envKey.includes('BEGIN PUBLIC KEY')) {
    return envKey.replace(/\\n/g, '\n');
  }
  return DEFAULT_PUBLIC_KEY_PEM;
}

function getRevokedIds(): Set<string> {
  const raw = (process.env.VOWLENS_REVOKED_LICENSE_IDS || '').trim();
  if (!raw) return new Set();
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

export function verifySignedLicenseKey(
  rawKey: string,
  now = new Date(),
  overridePublicKeyPem?: string
): VerifiedLicenseResult {
  const trimmed = String(rawKey || '').trim();
  if (!trimmed) {
    return { valid: false, status: 'UNACTIVATED', reason: 'No license key provided.' };
  }

  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts[0] !== 'VL1') {
    return { valid: false, status: 'INVALID', reason: 'Malformed VowLens license format (expected VL1.<payload>.<signature>).' };
  }

  const [, payloadB64, sigB64] = parts;
  let payload: LicensePayload;
  try {
    const jsonStr = Buffer.from(payloadB64, 'base64url').toString('utf8');
    payload = JSON.parse(jsonStr);
  } catch {
    return { valid: false, status: 'INVALID', reason: 'Corrupted license payload encoding.' };
  }

  if (
    !payload ||
    typeof payload.licenseId !== 'string' ||
    typeof payload.studioName !== 'string' ||
    typeof payload.email !== 'string' ||
    !['TRIAL', 'STANDARD', 'LIFETIME', 'REVOKED'].includes(payload.licenseType)
  ) {
    return { valid: false, status: 'INVALID', reason: 'Incomplete license fields.' };
  }

  try {
    const pubKey = overridePublicKeyPem || getPublicKeyPem();
    const ok = crypto.verify(
      null,
      Buffer.from(`VL1.${payloadB64}`, 'utf8'),
      pubKey,
      Buffer.from(sigB64, 'base64url')
    );
    if (!ok) {
      return { valid: false, status: 'INVALID', reason: 'Cryptographic signature verification failed.' };
    }
  } catch (err: any) {
    return { valid: false, status: 'INVALID', reason: `Signature check error: ${err.message}` };
  }

  if (payload.licenseType === 'REVOKED' || getRevokedIds().has(payload.licenseId)) {
    return {
      valid: false,
      status: 'REVOKED',
      reason: 'This license key has been revoked.',
      payload,
      signature: sigB64,
    };
  }

  if (typeof payload.maxMajorVersion === 'number' && APP_MAJOR_VERSION > payload.maxMajorVersion) {
    return {
      valid: false,
      status: 'EXPIRED',
      reason: `License covers VowLens v${payload.maxMajorVersion}.x (current app is v${APP_MAJOR_VERSION}.x).`,
      payload,
      signature: sigB64,
    };
  }

  if (payload.expiresAt) {
    const expMs = new Date(payload.expiresAt).getTime();
    if (!Number.isFinite(expMs)) {
      return { valid: false, status: 'INVALID', reason: 'Invalid expiration timestamp.' };
    }
    const nowMs = now.getTime();
    const graceMs = Math.max(0, Number(payload.graceDays || 0)) * 86400 * 1000;

    if (nowMs > expMs + graceMs) {
      return {
        valid: false,
        status: 'EXPIRED',
        reason: `License expired on ${new Date(expMs).toLocaleDateString()}.`,
        payload,
        signature: sigB64,
        daysRemaining: 0,
      };
    }

    if (nowMs > expMs) {
      const graceDaysLeft = Math.ceil((expMs + graceMs - nowMs) / 86400000);
      return {
        valid: true,
        status: 'GRACE',
        reason: `License expired; ${graceDaysLeft} grace day(s) remaining.`,
        payload,
        signature: sigB64,
        daysRemaining: graceDaysLeft,
      };
    }

    const daysRemaining = Math.max(1, Math.ceil((expMs - nowMs) / 86400000));
    return {
      valid: true,
      status: 'ACTIVE',
      payload,
      signature: sigB64,
      daysRemaining,
    };
  }

  return {
    valid: true,
    status: 'ACTIVE',
    payload,
    signature: sigB64,
    daysRemaining: null,
  };
}
