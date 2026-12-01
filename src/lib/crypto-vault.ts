import crypto from 'crypto';
import { getVaultEncryptionKey } from './runtime-secrets';

const ALGO = 'aes-256-gcm';

export function encryptSecret(plaintext: string): string {
  if (!plaintext) return '';
  const key = getVaultEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptSecret(ciphertext: string): string {
  if (!ciphertext) return '';
  if (!ciphertext.startsWith('v1:')) {
    throw new Error('Unsupported encrypted payload version');
  }
  const parts = ciphertext.split(':');
  if (parts.length !== 4) {
    throw new Error('Malformed encrypted secret');
  }
  const [, ivB64, tagB64, dataB64] = parts;
  const key = getVaultEncryptionKey();
  const iv = Buffer.from(ivB64, 'base64url');
  const tag = Buffer.from(tagB64, 'base64url');
  const data = Buffer.from(dataB64, 'base64url');
  const decipher = crypto.createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString('utf8');
}

export function redactSecrets(input: string): string {
  if (!input) return '';
  return input
    .replace(/ya29\.[a-zA-Z0-9._-]+/g, '[REDACTED_OAUTH_TOKEN]')
    .replace(/1\/\/[a-zA-Z0-9._-]+/g, '[REDACTED_REFRESH_TOKEN]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[REDACTED]')
    .replace(/(client_secret|refresh_token|access_token|password|passwordHash|ADMIN_JWT_SECRET|CAMERA_INGEST_API_KEY)=([^\s&"']+)/gi, '$1=[REDACTED]');
}
