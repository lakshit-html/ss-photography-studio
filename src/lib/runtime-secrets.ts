import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getWritableDataDir, isServerlessEnv } from './paths';

const COMPROMISED_DEFAULTS = new Set([
  'ss_photography_super_secret_jwt_key_2026_change_in_production',
  'ss_cam_ingest_key_wedding_2026',
  'changeme',
  'secret',
]);

interface LocalSecretsFile {
  jwtSecret: string;
  vaultKeyHex: string;
  ingestKey: string;
  createdAt: string;
}

let cachedSecrets: LocalSecretsFile | null = null;

function isCloudHostedProduction(): boolean {
  return isServerlessEnv() || !!(process.env.RENDER || process.env.K_SERVICE);
}

function getLocalSecretsPath(): string {
  const base = process.env.VOWLENS_DATA_DIR
    ? getWritableDataDir()
    : path.join(getWritableDataDir(), '.vowlens');
  return path.join(base, 'runtime-secrets.json');
}

function loadOrCreateLocalSecrets(): LocalSecretsFile {
  if (cachedSecrets) return cachedSecrets;

  const secretsPath = getLocalSecretsPath();
  if (fs.existsSync(secretsPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(secretsPath, 'utf8'));
      if (parsed.jwtSecret && parsed.vaultKeyHex && parsed.ingestKey) {
        cachedSecrets = parsed;
        return parsed;
      }
    } catch {
      // Regenerate only if unreadable
    }
  }

  const generated: LocalSecretsFile = {
    jwtSecret: crypto.randomBytes(48).toString('hex'),
    vaultKeyHex: crypto.randomBytes(32).toString('hex'),
    ingestKey: `vl_ing_${crypto.randomBytes(24).toString('hex')}`,
    createdAt: new Date().toISOString(),
  };

  try {
    fs.mkdirSync(path.dirname(secretsPath), { recursive: true });
    fs.writeFileSync(secretsPath, JSON.stringify(generated, null, 2), { mode: 0o600, encoding: 'utf8' });
  } catch {
    // Keep in-memory if filesystem is strictly read-only
  }

  cachedSecrets = generated;
  return generated;
}

export function getJwtSecretBytes(): Uint8Array {
  const envSecret = (process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET || '').trim();
  if (envSecret && envSecret.length >= 32 && !COMPROMISED_DEFAULTS.has(envSecret)) {
    return new TextEncoder().encode(envSecret);
  }

  if (isCloudHostedProduction()) {
    throw new Error('ADMIN_JWT_SECRET must be set (>= 32 chars, non-default) in cloud production environments.');
  }

  // Local / Electron standalone mode uses per-installation random CSPRNG secret
  return new TextEncoder().encode(loadOrCreateLocalSecrets().jwtSecret);
}

export function getVaultEncryptionKey(): Buffer {
  const envKey = (process.env.VOWLENS_TOKEN_KEY || process.env.VOWLENS_MASTER_KEY || '').trim();
  if (envKey && envKey.length >= 32 && !COMPROMISED_DEFAULTS.has(envKey)) {
    return crypto.createHash('sha256').update(envKey).digest();
  }

  if (isCloudHostedProduction()) {
    const jwtEnv = (process.env.ADMIN_JWT_SECRET || '').trim();
    if (jwtEnv && jwtEnv.length >= 32 && !COMPROMISED_DEFAULTS.has(jwtEnv)) {
      return crypto.createHash('sha256').update(`vowlens-vault:${jwtEnv}`).digest();
    }
    throw new Error('VOWLENS_TOKEN_KEY or ADMIN_JWT_SECRET must be configured in cloud production.');
  }

  return Buffer.from(loadOrCreateLocalSecrets().vaultKeyHex, 'hex');
}

export function getEffectiveIngestKey(): string | null {
  const envKey = (process.env.CAMERA_INGEST_API_KEY || '').trim();
  if (envKey && envKey.length >= 16 && !COMPROMISED_DEFAULTS.has(envKey)) {
    return envKey;
  }
  if (isCloudHostedProduction()) {
    return null;
  }
  return loadOrCreateLocalSecrets().ingestKey;
}

export function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}
