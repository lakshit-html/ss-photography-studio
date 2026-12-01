/**
 * VOWLENS — STUDIO-OWNED GOOGLE DRIVE v3 STORAGE ADAPTER
 *
 * Security & Multi-Studio Isolation:
 * - Each studio connects its own Google account using minimal `drive.file` scope
 * - Refresh tokens and client secrets are encrypted at rest via AES-256-GCM
 * - Access tokens are cached strictly per-studioId (zero cross-tenant token reuse)
 * - Drive fileIds and folder names are strictly validated and query-escaped
 * - Originals are never marked public; all retrieval goes through gated API routes
 */

import crypto from 'crypto';
import prisma from './prisma';
import { decryptSecret } from './crypto-vault';
import { isValidDriveFileId } from './paths';

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const DRIVE_RESUMABLE_CHUNK_SIZE = 2 * 1024 * 1024; // Exact multiple of 256 KiB

export interface GDriveFolderStructure {
  rootFolderId: string;
  studioFolderId: string;
  eventsFolderId: string;
  eventFolderId: string;
  originalsFolderId: string;
  previewsFolderId: string;
  thumbnailsFolderId: string;
  metadataFolderId: string;
}

export interface GDriveUploadResult {
  fileId: string;
  filename: string;
  size: number;
  mimeType: string;
  parentFolderId: string;
}

export interface StudioDriveCredentials {
  studioId: string;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  rootFolderId?: string;
}

export interface DriveHealthStatus {
  connected: boolean;
  accountEmail?: string | null;
  accountName?: string | null;
  quotaUsedBytes?: number | null;
  quotaTotalBytes?: number | null;
  rootFolderId?: string | null;
  scope: string;
  error?: string;
}

function escapeDriveQueryValue(val: string): string {
  return String(val || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function fetchWithBackoff(
  url: string,
  init: RequestInit = {},
  retries = 3
): Promise<Response> {
  let lastRes: Response | null = null;
  let lastErr: any;

  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const res = await fetch(url, init);
      if (res.status === 429 || (res.status >= 500 && res.status < 600)) {
        lastRes = res;
        if (attempt < retries - 1) {
          const delayMs = 500 * Math.pow(2, attempt);
          await new Promise((r) => setTimeout(r, delayMs));
          continue;
        }
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries - 1) {
        await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt)));
      }
    }
  }

  if (lastRes) return lastRes;
  throw lastErr || new Error('Google Drive request failed');
}

export class GoogleDriveAdapter {
  private static tokenCache = new Map<string, { token: string; expiresAt: number }>();
  private static folderCache = new Map<string, string>();

  public static clearStudioCache(studioId: string): void {
    this.tokenCache.delete(studioId);
    for (const key of Array.from(this.folderCache.keys())) {
      if (key.startsWith(`${studioId}::`)) {
        this.folderCache.delete(key);
      }
    }
  }

  public static async resolveStudioCredentials(
    studioId = 'studio_default'
  ): Promise<StudioDriveCredentials | null> {
    const conn = await prisma.googleDriveConnection.findUnique({
      where: { studioId },
    });

    if (conn && conn.status === 'CONNECTED' && conn.encryptedRefreshToken) {
      const refreshToken = decryptSecret(conn.encryptedRefreshToken);
      const clientId = (conn.clientId || process.env.GDRIVE_CLIENT_ID || '').trim();
      const clientSecret = conn.encryptedClientSecret
        ? decryptSecret(conn.encryptedClientSecret)
        : (process.env.GDRIVE_CLIENT_SECRET || '').trim();

      if (clientId && refreshToken) {
        return {
          studioId,
          clientId,
          clientSecret: clientSecret || '',
          refreshToken,
          rootFolderId: conn.rootFolderId || undefined,
        };
      }
    }

    // Backward-compatible env credentials ONLY for default studio when DB connection is not explicitly disconnected
    if (studioId === 'studio_default' && conn?.status !== 'DISCONNECTED') {
      const clientId = (process.env.GDRIVE_CLIENT_ID || '').trim();
      const clientSecret = (process.env.GDRIVE_CLIENT_SECRET || '').trim();
      const refreshToken = (process.env.GDRIVE_REFRESH_TOKEN || '').trim();
      if (clientId && clientSecret && refreshToken) {
        return {
          studioId,
          clientId,
          clientSecret,
          refreshToken,
          rootFolderId: (conn?.rootFolderId || process.env.GDRIVE_ROOT_FOLDER_ID || '').trim() || undefined,
        };
      }
    }

    return null;
  }

  public static async isConfiguredForStudio(studioId = 'studio_default'): Promise<boolean> {
    const creds = await this.resolveStudioCredentials(studioId);
    return !!creds;
  }

  /**
   * Legacy sync check kept for diagnostics/tests when checking env fallback.
   */
  public static isConfigured(): boolean {
    return !!(
      (process.env.GDRIVE_CLIENT_ID &&
        process.env.GDRIVE_CLIENT_SECRET &&
        process.env.GDRIVE_REFRESH_TOKEN) ||
      process.env.GDRIVE_ACCESS_TOKEN
    );
  }

  public static async getAccessToken(studioId = 'studio_default'): Promise<string> {
    const cached = this.tokenCache.get(studioId);
    const now = Date.now();
    if (cached && cached.expiresAt > now + 60_000) {
      return cached.token;
    }

    const creds = await this.resolveStudioCredentials(studioId);
    if (!creds) {
      throw new Error('Google Drive is not connected for this studio.');
    }

    const params = new URLSearchParams({
      client_id: creds.clientId,
      refresh_token: creds.refreshToken,
      grant_type: 'refresh_token',
    });
    if (creds.clientSecret) {
      params.set('client_secret', creds.clientSecret);
    }

    const response = await fetchWithBackoff('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });

    if (!response.ok) {
      const status = response.status;
      await prisma.googleDriveConnection
        .updateMany({
          where: { studioId },
          data: { status: 'ERROR', lastError: `OAuth refresh failed (HTTP ${status})` },
        })
        .catch(() => {});
      throw new Error(`Google Drive token refresh failed (HTTP ${status}). Please reconnect Google Drive.`);
    }

    const tokenData = await response.json();
    const accessToken = tokenData.access_token as string;
    const expiresInSec = Number(tokenData.expires_in || 3600);
    this.tokenCache.set(studioId, {
      token: accessToken,
      expiresAt: now + expiresInSec * 1000,
    });

    return accessToken;
  }

  public static async checkHealth(studioId = 'studio_default'): Promise<DriveHealthStatus> {
    try {
      const token = await this.getAccessToken(studioId);
      const res = await fetchWithBackoff(
        'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress),storageQuota(limit,usage)',
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) {
        return {
          connected: false,
          scope: DRIVE_SCOPE,
          error: `Drive API returned HTTP ${res.status}`,
        };
      }
      const about = await res.json();
      const total = about?.storageQuota?.limit ? Number(about.storageQuota.limit) : null;
      const used = about?.storageQuota?.usage ? Number(about.storageQuota.usage) : null;
      const email = about?.user?.emailAddress || null;
      const name = about?.user?.displayName || null;

      await prisma.googleDriveConnection
        .updateMany({
          where: { studioId },
          data: {
            accountEmail: email,
            accountName: name,
            storageQuotaTotalBytes: total !== null ? BigInt(total) : null,
            storageQuotaUsedBytes: used !== null ? BigInt(used) : null,
            status: 'CONNECTED',
            lastCheckedAt: new Date(),
            lastError: null,
          },
        })
        .catch(() => {});

      const conn = await prisma.googleDriveConnection.findUnique({ where: { studioId } });

      return {
        connected: true,
        accountEmail: email,
        accountName: name,
        quotaUsedBytes: used,
        quotaTotalBytes: total,
        rootFolderId: conn?.rootFolderId || null,
        scope: conn?.scope || DRIVE_SCOPE,
      };
    } catch (err: any) {
      return {
        connected: false,
        scope: DRIVE_SCOPE,
        error: err.message || 'Drive connection unavailable',
      };
    }
  }

  public static async getOrCreateFolder(
    folderName: string,
    parentFolderId?: string,
    studioId = 'studio_default'
  ): Promise<string> {
    if (parentFolderId && !isValidDriveFileId(parentFolderId)) {
      throw new Error('Invalid parent Drive folder ID');
    }

    const cleanName = folderName.trim().slice(0, 120) || 'Folder';
    const cacheKey = `${studioId}::${parentFolderId || 'root'}::${cleanName}`;
    if (this.folderCache.has(cacheKey)) {
      return this.folderCache.get(cacheKey)!;
    }

    const token = await this.getAccessToken(studioId);
    const escaped = escapeDriveQueryValue(cleanName);
    let q = `mimeType = 'application/vnd.google-apps.folder' and name = '${escaped}' and trashed = false`;
    if (parentFolderId) {
      q += ` and '${parentFolderId}' in parents`;
    }

    const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&spaces=drive`;
    const searchRes = await fetchWithBackoff(searchUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (searchRes.ok) {
      const searchData = await searchRes.json();
      if (searchData.files && searchData.files.length > 0) {
        const existingId = searchData.files[0].id;
        this.folderCache.set(cacheKey, existingId);
        return existingId;
      }
    }

    const folderMetadata: Record<string, any> = {
      name: cleanName,
      mimeType: 'application/vnd.google-apps.folder',
    };
    if (parentFolderId) {
      folderMetadata.parents = [parentFolderId];
    }

    const createRes = await fetchWithBackoff('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(folderMetadata),
    });

    if (!createRes.ok) {
      throw new Error(`Failed to create Drive folder "${cleanName}" (HTTP ${createRes.status})`);
    }

    const newFolder = await createRes.json();
    this.folderCache.set(cacheKey, newFolder.id);
    return newFolder.id;
  }

  /**
   * Ensures folder structure:
   * VowLens / <Studio Name> / Events / <Event Name> / (Originals | Previews | Thumbnails | Metadata)
   */
  public static async ensureEventHierarchy(
    eventNameOrId: string,
    studioId = 'studio_default',
    studioName = 'Studio'
  ): Promise<GDriveFolderStructure> {
    const creds = await this.resolveStudioCredentials(studioId);
    const rootFolderId = creds?.rootFolderId && isValidDriveFileId(creds.rootFolderId)
      ? creds.rootFolderId
      : await this.getOrCreateFolder('VowLens', undefined, studioId);

    const cleanStudio = (studioName || 'Studio').replace(/[<>:"/\\|?*]+/g, ' ').trim() || 'Studio';
    const studioFolderId = await this.getOrCreateFolder(cleanStudio, rootFolderId, studioId);
    const eventsFolderId = await this.getOrCreateFolder('Events', studioFolderId, studioId);

    const cleanEvent = (eventNameOrId || 'Wedding Event').replace(/[<>:"/\\|?*]+/g, ' ').trim() || 'Wedding Event';
    const eventFolderId = await this.getOrCreateFolder(cleanEvent, eventsFolderId, studioId);

    const [originalsFolderId, previewsFolderId, thumbnailsFolderId, metadataFolderId] = await Promise.all([
      this.getOrCreateFolder('Originals', eventFolderId, studioId),
      this.getOrCreateFolder('Previews', eventFolderId, studioId),
      this.getOrCreateFolder('Thumbnails', eventFolderId, studioId),
      this.getOrCreateFolder('Metadata', eventFolderId, studioId),
    ]);

    return {
      rootFolderId,
      studioFolderId,
      eventsFolderId,
      eventFolderId,
      originalsFolderId,
      previewsFolderId,
      thumbnailsFolderId,
      metadataFolderId,
    };
  }

  public static async uploadFile(
    filename: string,
    buffer: Buffer,
    parentFolderId: string,
    mimeType = 'image/jpeg',
    studioId = 'studio_default'
  ): Promise<GDriveUploadResult> {
    if (!isValidDriveFileId(parentFolderId)) {
      throw new Error('Invalid Google Drive parentFolderId');
    }
    const token = await this.getAccessToken(studioId);
    const boundary = `vowlens_${crypto.randomBytes(12).toString('hex')}`;
    const delimiter = `\r\n--${boundary}\r\n`;
    const closeDelimiter = `\r\n--${boundary}--`;

    const metadata = { name: filename, parents: [parentFolderId] };
    const multipartBody = Buffer.concat([
      Buffer.from(
        delimiter +
          'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
          JSON.stringify(metadata) +
          delimiter +
          `Content-Type: ${mimeType}\r\n\r\n`
      ),
      buffer,
      Buffer.from(closeDelimiter),
    ]);

    const uploadUrl =
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,mimeType,parents';

    const response = await fetchWithBackoff(uploadUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
        'Content-Length': String(multipartBody.length),
      },
      body: multipartBody,
    });

    if (!response.ok) {
      throw new Error(`Google Drive upload failed (HTTP ${response.status})`);
    }

    const file = await response.json();
    return {
      fileId: file.id,
      filename: file.name,
      size: Number(file.size) || buffer.length,
      mimeType: file.mimeType || mimeType,
      parentFolderId,
    };
  }

  public static async createResumableUploadSession(
    filename: string,
    parentFolderId: string,
    mimeType = 'image/jpeg',
    fileSize?: number,
    origin?: string,
    studioId = 'studio_default'
  ): Promise<{ uploadUrl: string; safeFilename: string }> {
    if (!isValidDriveFileId(parentFolderId)) {
      throw new Error('Invalid parent Drive folder ID');
    }
    const token = await this.getAccessToken(studioId);
    const safeFilename = `${Date.now()}_${filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;

    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': mimeType,
    };
    if (fileSize && fileSize > 0) {
      headers['X-Upload-Content-Length'] = String(fileSize);
    }
    if (origin) {
      headers['Origin'] = origin;
    }

    const initUrl =
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,mimeType,parents';

    const response = await fetchWithBackoff(initUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: safeFilename, parents: [parentFolderId] }),
    });

    if (!response.ok) {
      throw new Error(`Google Drive resumable session failed (HTTP ${response.status})`);
    }

    const uploadUrl = response.headers.get('location');
    if (!uploadUrl) {
      throw new Error('Google Drive did not return a resumable upload Location header');
    }

    return { uploadUrl, safeFilename };
  }

  public static async streamFile(fileId: string, studioId = 'studio_default'): Promise<Response> {
    if (!isValidDriveFileId(fileId)) {
      throw new Error('Invalid Google Drive fileId');
    }
    const token = await this.getAccessToken(studioId);
    const downloadUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;

    const response = await fetchWithBackoff(downloadUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok || !response.body) {
      throw new Error(`Drive stream failed for ${fileId} (HTTP ${response.status})`);
    }

    return response;
  }

  public static async downloadFile(fileId: string, studioId = 'studio_default'): Promise<Buffer> {
    const response = await this.streamFile(fileId, studioId);
    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  public static async getFileMetadata(fileId: string, studioId = 'studio_default'): Promise<Record<string, any>> {
    if (!isValidDriveFileId(fileId)) {
      throw new Error('Invalid Google Drive fileId');
    }
    const token = await this.getAccessToken(studioId);
    const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,size,mimeType,parents,createdTime`;

    const response = await fetchWithBackoff(url, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      throw new Error(`Drive metadata lookup failed (HTTP ${response.status})`);
    }
    return response.json();
  }

  public static async deleteFile(fileId: string, studioId = 'studio_default'): Promise<boolean> {
    if (!isValidDriveFileId(fileId)) return false;
    const token = await this.getAccessToken(studioId);
    const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`;

    const response = await fetchWithBackoff(url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });

    return response.ok || response.status === 404;
  }
}
