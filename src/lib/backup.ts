import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import prisma from './prisma';
import { getBackupsDir, resolveContainedPath, sanitizeFilenameSegment } from './paths';

export interface BackupSummary {
  filename: string;
  createdAt: string;
  sizeBytes: number;
  sha256: string;
  studioId: string;
  counts?: {
    events: number;
    photos: number;
    faceEmbeddings: number;
  };
}

function sha256Text(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

export async function createStudioBackup(studioId: string, label = 'manual'): Promise<BackupSummary> {
  const backupsDir = getBackupsDir();
  fs.mkdirSync(backupsDir, { recursive: true });

  const [studio, events, photos, faces, settings, storageConfig, watermark, licenses, guestConfigs] =
    await Promise.all([
      prisma.studio.findUnique({
        where: { id: studioId },
        select: {
          id: true,
          name: true,
          slug: true,
          ownerName: true,
          email: true,
          phone: true,
          location: true,
          logoUrl: true,
          onboardingCompleted: true,
          onboardingStep: true,
          createdAt: true,
        },
      }),
      prisma.event.findMany({ where: { studioId } }),
      prisma.photo.findMany({ where: { studioId } }),
      prisma.faceEmbedding.findMany({ where: { studioId } }),
      prisma.studioSettings.findUnique({ where: { studioId } }),
      prisma.storageConfiguration.findUnique({ where: { studioId } }),
      prisma.watermarkSettings.findMany({ where: { studioId } }),
      prisma.license.findMany({ where: { studioId } }),
      prisma.guestAccessConfiguration.findMany({ where: { studioId } }),
    ]);

  const payload = {
    format: 'vowlens-backup-v1',
    createdAt: new Date().toISOString(),
    label,
    studioId,
    // Note: OAuth refresh tokens and password hashes are intentionally excluded from portable backups
    studio,
    settings,
    storageConfig,
    watermark,
    licenses,
    guestConfigs,
    events: events.map((e) => ({
      ...e,
      usedStorageBytes: e.usedStorageBytes.toString(),
    })),
    photos,
    faceEmbeddings: faces,
  };

  const bodyJson = JSON.stringify(payload, null, 2);
  const checksum = sha256Text(bodyJson);
  const envelope = JSON.stringify({ sha256: checksum, payload }, null, 2);

  const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 24) || 'backup';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `vowlens-${studioId}-${safeLabel}-${stamp}.json`;
  const target = resolveContainedPath(backupsDir, filename);

  fs.writeFileSync(target, envelope, { mode: 0o600, encoding: 'utf8' });

  return {
    filename,
    createdAt: payload.createdAt,
    sizeBytes: Buffer.byteLength(envelope, 'utf8'),
    sha256: checksum,
    studioId,
    counts: {
      events: events.length,
      photos: photos.length,
      faceEmbeddings: faces.length,
    },
  };
}

export function listStudioBackups(studioId: string): BackupSummary[] {
  const backupsDir = getBackupsDir();
  if (!fs.existsSync(backupsDir)) return [];

  const files = fs
    .readdirSync(backupsDir)
    .filter((f) => f.endsWith('.json') && f.startsWith(`vowlens-${studioId}-`));

  const out: BackupSummary[] = [];
  for (const f of files) {
    try {
      const fullPath = resolveContainedPath(backupsDir, f);
      const raw = fs.readFileSync(fullPath, 'utf8');
      const parsed = JSON.parse(raw);
      const payload = parsed.payload;
      if (!payload || payload.studioId !== studioId) continue;
      out.push({
        filename: f,
        createdAt: payload.createdAt || '',
        sizeBytes: Buffer.byteLength(raw, 'utf8'),
        sha256: parsed.sha256 || '',
        studioId,
        counts: {
          events: Array.isArray(payload.events) ? payload.events.length : 0,
          photos: Array.isArray(payload.photos) ? payload.photos.length : 0,
          faceEmbeddings: Array.isArray(payload.faceEmbeddings) ? payload.faceEmbeddings.length : 0,
        },
      });
    } catch {
      // Skip unreadable entry
    }
  }

  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function verifyBackupIntegrity(studioId: string, filename: string): { valid: boolean; reason?: string; payload?: any } {
  try {
    const safeName = sanitizeFilenameSegment(filename);
    if (!safeName.startsWith(`vowlens-${studioId}-`)) {
      return { valid: false, reason: 'Backup belongs to another studio or invalid prefix.' };
    }
    const target = resolveContainedPath(getBackupsDir(), safeName);
    if (!fs.existsSync(target)) {
      return { valid: false, reason: 'Backup file not found.' };
    }
    const parsed = JSON.parse(fs.readFileSync(target, 'utf8'));
    if (!parsed?.payload || !parsed?.sha256) {
      return { valid: false, reason: 'Malformed backup structure.' };
    }
    const expected = sha256Text(JSON.stringify(parsed.payload, null, 2));
    if (expected !== parsed.sha256) {
      return { valid: false, reason: 'SHA-256 integrity mismatch.' };
    }
    return { valid: true, payload: parsed.payload };
  } catch (err: any) {
    return { valid: false, reason: err.message || 'Verification error.' };
  }
}

export async function restoreStudioBackup(
  studioId: string,
  filename: string
): Promise<{ restoredEvents: number; restoredPhotos: number; restoredFaces: number }> {
  const check = verifyBackupIntegrity(studioId, filename);
  if (!check.valid || !check.payload) {
    throw new Error(check.reason || 'Backup integrity verification failed');
  }

  // Create automatic safety snapshot before restoring
  await createStudioBackup(studioId, 'pre-restore');

  const p = check.payload;
  let restoredEvents = 0;
  let restoredPhotos = 0;
  let restoredFaces = 0;

  if (Array.isArray(p.events)) {
    for (const ev of p.events) {
      await prisma.event.upsert({
        where: { id: ev.id },
        update: {
          title: ev.title,
          eventType: ev.eventType || 'WEDDING',
          brideName: ev.brideName ?? null,
          groomName: ev.groomName ?? null,
          location: ev.location ?? null,
          description: ev.description ?? null,
          status: ev.status || 'ACTIVE',
          isPublic: ev.isPublic ?? true,
          allowGuestDownloads: ev.allowGuestDownloads ?? true,
          downloadWatermarkedOnly: ev.downloadWatermarkedOnly ?? false,
          guestAccessPaused: ev.guestAccessPaused ?? false,
        },
        create: {
          id: ev.id,
          studioId,
          title: ev.title,
          slug: ev.slug,
          eventType: ev.eventType || 'WEDDING',
          brideName: ev.brideName ?? null,
          groomName: ev.groomName ?? null,
          eventDate: new Date(ev.eventDate),
          location: ev.location ?? null,
          coverPhoto: ev.coverPhoto ?? null,
          description: ev.description ?? null,
          isPublic: ev.isPublic ?? true,
          status: ev.status || 'ACTIVE',
          allowGuestDownloads: ev.allowGuestDownloads ?? true,
          downloadWatermarkedOnly: ev.downloadWatermarkedOnly ?? false,
          guestAccessPaused: ev.guestAccessPaused ?? false,
          maxStorageMB: ev.maxStorageMB || 10000,
          usedStorageBytes: BigInt(ev.usedStorageBytes || '0'),
          qrCodeDataUrl: ev.qrCodeDataUrl ?? null,
        },
      });
      restoredEvents++;
    }
  }

  if (Array.isArray(p.photos)) {
    for (const ph of p.photos) {
      await prisma.photo.upsert({
        where: { id: ph.id },
        update: {},
        create: {
          id: ph.id,
          studioId,
          eventId: ph.eventId,
          originalUrl: ph.originalUrl,
          previewUrl: ph.previewUrl,
          thumbnailUrl: ph.thumbnailUrl,
          driveOriginalFileId: ph.driveOriginalFileId ?? null,
          drivePreviewFileId: ph.drivePreviewFileId ?? null,
          driveThumbnailFileId: ph.driveThumbnailFileId ?? null,
          uploadStatus: ph.uploadStatus || 'SYNCED',
          indexVersion: ph.indexVersion || 1,
          filename: ph.filename,
          fileSize: ph.fileSize,
          width: ph.width ?? null,
          height: ph.height ?? null,
          format: ph.format ?? null,
          sha256: ph.sha256,
          faceCount: ph.faceCount || 0,
          source: ph.source || 'MANUAL',
        },
      });
      restoredPhotos++;
    }
  }

  if (Array.isArray(p.faceEmbeddings)) {
    for (const fe of p.faceEmbeddings) {
      await prisma.faceEmbedding.upsert({
        where: { id: fe.id },
        update: {},
        create: {
          id: fe.id,
          studioId,
          photoId: fe.photoId,
          eventId: fe.eventId,
          indexVersion: fe.indexVersion || 1,
          boundingBox: fe.boundingBox,
          embedding: fe.embedding,
          externalFaceId: fe.externalFaceId ?? null,
          confidence: fe.confidence ?? 1.0,
        },
      });
      restoredFaces++;
    }
  }

  return { restoredEvents, restoredPhotos, restoredFaces };
}
