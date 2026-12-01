import fs from 'fs';
import os from 'os';
import path from 'path';

export function isServerlessEnv(): boolean {
  return !!(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.VERCEL_ENV);
}

/**
 * Returns the writable data root directory:
 * - Electron packaged app sets VOWLENS_DATA_DIR = app.getPath('userData')
 * - Serverless sets /tmp/vowlens
 * - Local Node dev defaults to process.cwd()
 */
export function getWritableDataDir(): string {
  if (process.env.VOWLENS_DATA_DIR) {
    return path.resolve(process.env.VOWLENS_DATA_DIR);
  }
  if (isServerlessEnv()) {
    return path.join(os.tmpdir(), 'vowlens');
  }
  return process.cwd();
}

export function getPublicStorageDir(): string {
  if (process.env.STORAGE_PUBLIC_DIR) {
    return path.resolve(process.env.STORAGE_PUBLIC_DIR);
  }
  if (process.env.VOWLENS_DATA_DIR) {
    return path.join(getWritableDataDir(), 'uploads');
  }
  if (isServerlessEnv()) {
    return path.join(getWritableDataDir(), 'public_uploads');
  }
  return path.resolve(process.cwd(), 'public', 'uploads');
}

export function getPrivateStorageDir(): string {
  if (process.env.STORAGE_PRIVATE_DIR) {
    return path.resolve(process.env.STORAGE_PRIVATE_DIR);
  }
  if (process.env.VOWLENS_DATA_DIR) {
    return path.join(getWritableDataDir(), 'storage', 'events');
  }
  if (isServerlessEnv()) {
    return path.join(getWritableDataDir(), 'private_events');
  }
  return path.resolve(process.cwd(), 'storage', 'events');
}

export function getLegacyPrivateDir(): string {
  return path.resolve(getWritableDataDir(), 'storage', 'originals');
}

export function getModelsDir(): string {
  if (process.env.VOWLENS_MODELS_DIR) {
    return path.resolve(process.env.VOWLENS_MODELS_DIR);
  }
  return path.resolve(process.cwd(), 'models');
}

export function getLogsDir(): string {
  return path.join(getWritableDataDir(), 'logs');
}

export function getBackupsDir(): string {
  return path.join(getWritableDataDir(), 'backups');
}

export function getUploaderDataDir(): string {
  if (process.env.VOWLENS_DATA_DIR) {
    return path.join(getWritableDataDir(), 'uploader');
  }
  return path.resolve(process.cwd(), 'uploader');
}

export function isValidIdentifier(value: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(value);
}

export function isValidDriveFileId(value: string): boolean {
  return /^[a-zA-Z0-9_-]{10,160}$/.test(value);
}

export function sanitizeFilenameSegment(raw: string): string {
  const base = path.basename(String(raw || '')).replace(/[\r\n\0]/g, '');
  if (!base || base === '.' || base === '..') {
    throw new Error('Invalid filename segment');
  }
  return base;
}

export function sanitizeHeaderFilename(raw: string): string {
  const clean = sanitizeFilenameSegment(raw).replace(/["\\;]/g, '_');
  return clean || 'download.jpg';
}

/**
 * Resolves a target path strictly inside baseDir, blocking traversal (`..`, symlinks escaping root).
 */
export function resolveContainedPath(baseDir: string, ...segments: string[]): string {
  const resolvedBase = path.resolve(baseDir);
  for (const seg of segments) {
    if (!seg || seg.includes('\0')) {
      throw new Error('Invalid path segment');
    }
    const parts = seg.split(/[\\/]+/);
    for (const part of parts) {
      if (part === '..' || part === '.') {
        throw new Error('Path traversal segment rejected');
      }
    }
  }

  const target = path.resolve(resolvedBase, ...segments);
  const normalizedBase = resolvedBase.endsWith(path.sep) ? resolvedBase : resolvedBase + path.sep;

  if (target !== resolvedBase && !target.startsWith(normalizedBase)) {
    throw new Error('Resolved path escapes base directory');
  }

  if (fs.existsSync(resolvedBase) && fs.existsSync(target)) {
    const realBase = fs.realpathSync(resolvedBase);
    const realTarget = fs.realpathSync(target);
    const realNorm = realBase.endsWith(path.sep) ? realBase : realBase + path.sep;
    if (realTarget !== realBase && !realTarget.startsWith(realNorm)) {
      throw new Error('Symlink path escapes base directory');
    }
  }

  return target;
}
