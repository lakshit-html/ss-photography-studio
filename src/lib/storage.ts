import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import prisma from './prisma';
import { GoogleDriveAdapter } from './gdrive';
import {
  getPrivateStorageDir,
  getPublicStorageDir,
  isValidDriveFileId,
  isValidIdentifier,
  resolveContainedPath,
  sanitizeFilenameSegment,
} from './paths';

export interface StorageResult {
  url: string;
  path: string;
  size: number;
  isPrivate: boolean;
  gdriveFileId?: string;
}

export interface StorageMetrics {
  provider: string;
  storageBaseDir: string;
  publicUploadDir: string;
  originalsBytes: number;
  previewsBytes: number;
  thumbnailsBytes: number;
  totalBytes: number;
  totalOriginalsCount: number;
  totalPreviewsCount: number;
  totalThumbnailsCount: number;
}

function ensureDirectoryExists(dirPath: string) {
  try {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  } catch {
    // Non-fatal on read-only containers
  }
}

export function computeSHA256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export class StorageService {
  public static getPublicBaseDir(): string {
    const dir = getPublicStorageDir();
    ensureDirectoryExists(dir);
    return dir;
  }

  public static getPrivateBaseDir(): string {
    const dir = getPrivateStorageDir();
    ensureDirectoryExists(dir);
    return dir;
  }

  public static async saveFile(
    eventId: string,
    category: 'originals' | 'previews' | 'thumbnails' | 'branding',
    filename: string,
    buffer: Buffer,
    options?: {
      studioId?: string;
      studioName?: string;
      eventTitle?: string;
      syncToDrive?: boolean;
    }
  ): Promise<StorageResult> {
    if (!isValidIdentifier(eventId)) {
      throw new Error('Invalid eventId for storage write');
    }

    const baseName = sanitizeFilenameSegment(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
    const safeFilename = `${Date.now()}_${baseName}`;
    const studioId = options?.studioId || 'studio_default';
    const syncToDrive = options?.syncToDrive !== false;

    let localFilePath = '';
    let publicUrl = '';
    let protectedUrl = '';

    try {
      if (category === 'originals') {
        const privateEventDir = resolveContainedPath(this.getPrivateBaseDir(), eventId, 'originals');
        ensureDirectoryExists(privateEventDir);
        localFilePath = resolveContainedPath(privateEventDir, safeFilename);

        await fs.promises.writeFile(localFilePath, buffer);
        protectedUrl = `/api/photos/original?event=${encodeURIComponent(eventId)}&file=${encodeURIComponent(safeFilename)}`;
      } else {
        const publicEventDir = resolveContainedPath(this.getPublicBaseDir(), eventId, category);
        ensureDirectoryExists(publicEventDir);
        localFilePath = resolveContainedPath(publicEventDir, safeFilename);

        await fs.promises.writeFile(localFilePath, buffer);
        publicUrl = `/uploads/${encodeURIComponent(eventId)}/${category}/${encodeURIComponent(safeFilename)}`;
      }
        const savedMirrors = await prisma.storageConfiguration
          .findUnique({ where: { studioId }, select: { localOriginalsDir: true } })
          .catch(() => null);
        if (savedMirrors?.localOriginalsDir && fs.existsSync(path.dirname(savedMirrors.localOriginalsDir))) {
          try {
            const eventFolderName = sanitizeFilenameSegment(options?.eventTitle || eventId).slice(0, 80);
            const mirrorDir = resolveContainedPath(
              path.resolve(savedMirrors.localOriginalsDir),
              eventFolderName,
              category
            );
            ensureDirectoryExists(mirrorDir);
            const mirrorFile = resolveContainedPath(mirrorDir, safeFilename);
            await fs.promises.writeFile(mirrorFile, buffer);
          } catch (mirrorErr: any) {
            console.warn(`[Sync Folder Notice] ${mirrorErr.message}`);
          }
        }
    } catch (localWriteErr: any) {
      console.warn(`[Storage Warning] Local write notice: ${localWriteErr.message}`);
    }

    let gdriveFileId: string | undefined;

    if (syncToDrive && category !== 'branding' && (await GoogleDriveAdapter.isConfiguredForStudio(studioId))) {
      try {
        const hierarchy = await GoogleDriveAdapter.ensureEventHierarchy(
          options?.eventTitle || eventId,
          studioId,
          options?.studioName || 'Studio'
        );
        let targetFolderId = hierarchy.eventFolderId;
        if (category === 'originals') targetFolderId = hierarchy.originalsFolderId;
        else if (category === 'previews') targetFolderId = hierarchy.previewsFolderId;
        else if (category === 'thumbnails') targetFolderId = hierarchy.thumbnailsFolderId;

        const uploadRes = await GoogleDriveAdapter.uploadFile(
          safeFilename,
          buffer,
          targetFolderId,
          'image/jpeg',
          studioId
        );
        gdriveFileId = uploadRes.fileId;
        if (category === 'originals') {
          protectedUrl = `/api/photos/gdrive/${gdriveFileId}?event=${encodeURIComponent(eventId)}&cat=originals&file=${encodeURIComponent(safeFilename)}`;
        } else {
          publicUrl = `/api/photos/gdrive/${gdriveFileId}?event=${encodeURIComponent(eventId)}&cat=${category}&file=${encodeURIComponent(safeFilename)}`;
        }
      } catch (gdriveErr: any) {
        console.warn(`[Google Drive Sync Warning] Local copy preserved: ${gdriveErr.message}`);
      }
    }

    if (!publicUrl) {
      publicUrl = `/api/photos/original?event=${encodeURIComponent(eventId)}&file=${encodeURIComponent(safeFilename)}`;
    }
    if (!protectedUrl) {
      protectedUrl = publicUrl;
    }

    return {
      url: category === 'originals' ? protectedUrl : publicUrl,
      path: localFilePath,
      size: buffer.length,
      isPrivate: category === 'originals',
      gdriveFileId,
    };
  }

  public static async deleteFile(fileUrl: string, studioId = 'studio_default'): Promise<boolean> {
    try {
      if (!fileUrl) return false;

      if (fileUrl.includes('/api/photos/gdrive/')) {
        const match = fileUrl.match(/\/api\/photos\/gdrive\/([a-zA-Z0-9_-]+)/);
        if (match && match[1] && isValidDriveFileId(match[1])) {
          const driveFileId = match[1];
          try {
            if (await GoogleDriveAdapter.isConfiguredForStudio(studioId)) {
              await GoogleDriveAdapter.deleteFile(driveFileId, studioId);
            }
          } catch (gErr: any) {
            console.warn(`[Google Drive Delete Notice] ${driveFileId}: ${gErr.message}`);
          }
        }

        // Also clean local cached file if present
        try {
          const urlObj = new URL(fileUrl, 'http://localhost');
          const ev = urlObj.searchParams.get('event');
          const cat = urlObj.searchParams.get('cat');
          const file = urlObj.searchParams.get('file');
          if (ev && file && isValidIdentifier(ev)) {
            const safeFile = sanitizeFilenameSegment(file);
            if (cat === 'originals') {
              const p = resolveContainedPath(this.getPrivateBaseDir(), ev, 'originals', safeFile);
              if (fs.existsSync(p)) await fs.promises.unlink(p).catch(() => {});
            } else if (cat === 'previews' || cat === 'thumbnails') {
              const p = resolveContainedPath(this.getPublicBaseDir(), ev, cat, safeFile);
              if (fs.existsSync(p)) await fs.promises.unlink(p).catch(() => {});
            }
          }
        } catch {
          // Ignore malformed local cleanup params
        }
        return true;
      }

      if (fileUrl.startsWith('/uploads/')) {
        const relParts = fileUrl
          .replace('/uploads/', '')
          .split('/')
          .filter(Boolean)
          .map((s) => decodeURIComponent(s));
        if (relParts.length > 0) {
          const fullPath = resolveContainedPath(this.getPublicBaseDir(), ...relParts);
          if (fs.existsSync(fullPath)) {
            await fs.promises.unlink(fullPath).catch(() => {});
          }
        }
        return true;
      }

      if (fileUrl.startsWith('/api/photos/original')) {
        const urlObj = new URL(fileUrl, 'http://localhost');
        const event = urlObj.searchParams.get('event');
        const file = urlObj.searchParams.get('file');
        if (event && file && isValidIdentifier(event)) {
          const sanitizedEvent = sanitizeFilenameSegment(event);
          const sanitizedFile = sanitizeFilenameSegment(file);
          const primaryPath = resolveContainedPath(this.getPrivateBaseDir(), sanitizedEvent, 'originals', sanitizedFile);
          if (fs.existsSync(primaryPath)) {
            await fs.promises.unlink(primaryPath).catch(() => {});
          }
          return true;
        }
      }

      return true;
    } catch (err) {
      console.error('Failed to delete file:', err);
      return false;
    }
  }

  public static async getEventStorageBytes(eventId: string): Promise<number> {
    if (!isValidIdentifier(eventId)) return 0;
    let total = 0;

    const calculateSize = async (dir: string) => {
      if (!fs.existsSync(dir)) return;
      const entries = await fs.promises.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          await calculateSize(fullPath);
        } else {
          const stat = await fs.promises.stat(fullPath);
          total += stat.size;
        }
      }
    };

    await calculateSize(resolveContainedPath(this.getPublicBaseDir(), eventId));
    await calculateSize(resolveContainedPath(this.getPrivateBaseDir(), eventId));
    return total;
  }

  public static async getStorageMetrics(): Promise<StorageMetrics> {
    let originalsBytes = 0;
    let previewsBytes = 0;
    let thumbnailsBytes = 0;
    let totalOriginalsCount = 0;
    let totalPreviewsCount = 0;
    let totalThumbnailsCount = 0;

    const scanDirectory = (dir: string, type: 'orig' | 'prev' | 'thumb') => {
      if (!fs.existsSync(dir)) return;
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scanDirectory(full, type);
        } else {
          const stat = fs.statSync(full);
          if (type === 'orig') {
            originalsBytes += stat.size;
            totalOriginalsCount++;
          } else if (type === 'prev') {
            previewsBytes += stat.size;
            totalPreviewsCount++;
          } else if (type === 'thumb') {
            thumbnailsBytes += stat.size;
            totalThumbnailsCount++;
          }
        }
      }
    };

    scanDirectory(this.getPrivateBaseDir(), 'orig');

    const publicBase = this.getPublicBaseDir();
    if (fs.existsSync(publicBase)) {
      const eventDirs = fs.readdirSync(publicBase, { withFileTypes: true });
      for (const ev of eventDirs) {
        if (ev.isDirectory()) {
          scanDirectory(path.join(publicBase, ev.name, 'previews'), 'prev');
          scanDirectory(path.join(publicBase, ev.name, 'thumbnails'), 'thumb');
        }
      }
    }

    return {
      provider: process.env.STORAGE_PROVIDER || 'gdrive',
      storageBaseDir: this.getPrivateBaseDir(),
      publicUploadDir: this.getPublicBaseDir(),
      originalsBytes,
      previewsBytes,
      thumbnailsBytes,
      totalBytes: originalsBytes + previewsBytes + thumbnailsBytes,
      totalOriginalsCount,
      totalPreviewsCount,
      totalThumbnailsCount,
    };
  }
}
