import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import chokidar, { FSWatcher } from 'chokidar';
import prisma from './prisma';
import { StorageService, computeSHA256 } from './storage';
import { ImageProcessor } from './watermark';
import { FaceRecognitionService } from './face-recognition';
import { GoogleDriveAdapter } from './gdrive';
import { writeDiagnosticLog } from './logger';
import { sanitizeFilenameSegment } from './paths';

const SUPPORTED_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const inFlightDedupe = new Set<string>();

export interface IngestImageInput {
  studioId: string;
  eventId: string;
  filename: string;
  buffer: Buffer;
  source?: string;
  sourceDevice?: string;
  originalSha256?: string;
  originalFileSize?: number;
  originalWidth?: number;
  originalHeight?: number;
  originalDriveFileId?: string;
  originalSafeFilename?: string;
  jobId?: string;
}

export interface IngestImageOutput {
  duplicate: boolean;
  photo: {
    id: string;
    filename: string;
    previewUrl: string;
    thumbnailUrl: string;
    faceCount: number;
  };
  eventId: string;
  eventTitle: string;
}

async function updateJob(jobId: string | undefined, data: Record<string, any>) {
  if (!jobId) return;
  await prisma.processingJob.update({ where: { id: jobId }, data }).catch(() => {});
}

export async function processAndIngestPhoto(input: IngestImageInput): Promise<IngestImageOutput> {
  const { studioId, eventId, buffer, jobId } = input;
  const originalFilename = sanitizeFilenameSegment(input.filename || `VWL_${Date.now()}.jpg`);

  await updateJob(jobId, { stage: 'VALIDATING', status: 'PROCESSING', progressPct: 10, startedAt: new Date() });

  // Validate image bytes via Sharp before touching disk or DB
  let meta: { width: number; height: number; format: string };
  try {
    meta = await ImageProcessor.getMetadata(buffer);
    if (!meta.width || !meta.height || !['jpeg', 'png', 'webp'].includes(meta.format)) {
      throw new Error(`Unsupported or corrupted image format: ${meta.format}`);
    }
  } catch (err: any) {
    await updateJob(jobId, { stage: 'FAILED', status: 'FAILED', errorMessage: err.message });
    throw err;
  }

  const sha256 = input.originalSha256 || computeSHA256(buffer);
  const lockKey = `${studioId}:${eventId}:${sha256}`;

  if (inFlightDedupe.has(lockKey)) {
    throw new Error('Photo is currently being processed');
  }
  inFlightDedupe.add(lockKey);

  try {
    const event = await prisma.event.findFirst({
      where: { id: eventId, studioId },
    });
    if (!event) {
      throw new Error('Target event not found for this studio');
    }

    const studio = await prisma.studio.findUnique({
      where: { id: studioId },
      select: { name: true },
    });

    const existingPhoto = await prisma.photo.findFirst({
      where: { eventId, studioId, sha256 },
    });

    if (existingPhoto) {
      await prisma.ingestionLog.create({
        data: {
          studioId,
          eventId,
          filename: originalFilename,
          fileSize: input.originalFileSize || buffer.length,
          status: 'DUPLICATE',
          errorMessage: 'Skipped: Identical SHA-256 photo already indexed in this event',
          sourceDevice: input.sourceDevice || 'Studio Import',
        },
      });
      await updateJob(jobId, {
        stage: 'COMPLETED',
        status: 'COMPLETED',
        progressPct: 100,
        completedAt: new Date(),
      });
      return {
        duplicate: true,
        photo: {
          id: existingPhoto.id,
          filename: existingPhoto.filename,
          previewUrl: existingPhoto.previewUrl,
          thumbnailUrl: existingPhoto.thumbnailUrl,
          faceCount: existingPhoto.faceCount,
        },
        eventId,
        eventTitle: event.title,
      };
    }

    await updateJob(jobId, { stage: 'PREPROCESSING', progressPct: 30 });

    const [watermarkSettings, storageCfg] = await Promise.all([
      prisma.watermarkSettings.findFirst({ where: { studioId } }),
      prisma.storageConfiguration.findUnique({ where: { studioId } }),
    ]);

    const syncOriginalsDrive = storageCfg ? storageCfg.uploadOriginalsDrive : true;
    const syncPreviewsDrive = storageCfg ? storageCfg.uploadPreviewsDrive : true;

    let originalUrl = '';
    let driveOriginalFileId: string | null = input.originalDriveFileId || null;

    if (driveOriginalFileId) {
      const safeOriginalName =
        input.originalSafeFilename || `${Date.now()}_${originalFilename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      originalUrl = `/api/photos/gdrive/${encodeURIComponent(driveOriginalFileId)}?event=${encodeURIComponent(eventId)}&cat=originals&file=${encodeURIComponent(safeOriginalName)}`;
    } else {
      const originalSaved = await StorageService.saveFile(eventId, 'originals', originalFilename, buffer, {
        studioId,
        studioName: studio?.name || 'Studio',
        eventTitle: event.title,
        syncToDrive: syncOriginalsDrive,
      });
      originalUrl = originalSaved.url;
      driveOriginalFileId = originalSaved.gdriveFileId || null;
    }

    const [watermarkedBuffer, thumbnailBuffer] = await Promise.all([
      ImageProcessor.generateWatermarkedPreview(buffer, {
        studioName: watermarkSettings?.studioName || studio?.name || 'VowLens Studio',
        opacity: watermarkSettings?.opacity ?? 0.7,
        sizePercentage: watermarkSettings?.sizePercentage ?? 15,
        position: (watermarkSettings?.position as any) || 'BOTTOM_RIGHT',
      }),
      ImageProcessor.generateThumbnail(buffer, storageCfg?.thumbnailWidth || 600),
    ]);

    await updateJob(jobId, { stage: 'UPLOADING', progressPct: 55 });

    const [previewSaved, thumbSaved] = await Promise.all([
      StorageService.saveFile(eventId, 'previews', originalFilename, watermarkedBuffer, {
        studioId,
        studioName: studio?.name || 'Studio',
        eventTitle: event.title,
        syncToDrive: syncPreviewsDrive,
      }),
      StorageService.saveFile(eventId, 'thumbnails', originalFilename, thumbnailBuffer, {
        studioId,
        studioName: studio?.name || 'Studio',
        eventTitle: event.title,
        syncToDrive: syncPreviewsDrive,
      }),
    ]);

    await updateJob(jobId, { stage: 'DETECTING_FACES', progressPct: 75 });

    const detectedFaces = await FaceRecognitionService.detectFaces(buffer);

    const trueFileSize = input.originalFileSize && input.originalFileSize > 0 ? input.originalFileSize : buffer.length;
    const trueWidth = input.originalWidth && input.originalWidth > 0 ? input.originalWidth : meta.width;
    const trueHeight = input.originalHeight && input.originalHeight > 0 ? input.originalHeight : meta.height;

    const photo = await prisma.photo.create({
      data: {
        studioId,
        eventId,
        filename: originalFilename,
        originalUrl,
        previewUrl: previewSaved.url,
        thumbnailUrl: thumbSaved.url,
        driveOriginalFileId,
        drivePreviewFileId: previewSaved.gdriveFileId || null,
        driveThumbnailFileId: thumbSaved.gdriveFileId || null,
        uploadStatus: driveOriginalFileId ? 'SYNCED' : 'LOCAL_ONLY',
        fileSize: trueFileSize,
        width: trueWidth,
        height: trueHeight,
        format: meta.format,
        sha256,
        source: input.source || 'MANUAL',
        faceCount: detectedFaces.length,
      },
    });

    if (detectedFaces.length > 0) {
      await prisma.faceEmbedding.createMany({
        data: detectedFaces.map((f) => ({
          studioId,
          photoId: photo.id,
          eventId,
          boundingBox: JSON.stringify(f.boundingBox),
          embedding: JSON.stringify(f.embedding),
          externalFaceId: f.externalFaceId,
          confidence: f.confidence,
        })),
      });
    }

    const totalAddedBytes = trueFileSize + watermarkedBuffer.length + thumbnailBuffer.length;
    await prisma.event.update({
      where: { id: eventId },
      data: {
        usedStorageBytes: {
          increment: BigInt(totalAddedBytes),
        },
      },
    });

    await prisma.ingestionLog.create({
      data: {
        studioId,
        eventId,
        filename: originalFilename,
        fileSize: trueFileSize,
        status: 'SUCCESS',
        sourceDevice: input.sourceDevice || 'VowLens Studio',
      },
    });

    await updateJob(jobId, {
      stage: 'COMPLETED',
      status: 'COMPLETED',
      progressPct: 100,
      completedAt: new Date(),
    });

    writeDiagnosticLog(
      'INFO',
      'INGEST',
      `Processed "${originalFilename}" (${detectedFaces.length} faces) for event ${event.title}`,
      studioId
    );

    return {
      duplicate: false,
      photo: {
        id: photo.id,
        filename: photo.filename,
        previewUrl: photo.previewUrl,
        thumbnailUrl: photo.thumbnailUrl,
        faceCount: detectedFaces.length,
      },
      eventId,
      eventTitle: event.title,
    };
  } catch (err: any) {
    await updateJob(jobId, {
      stage: 'FAILED',
      status: 'FAILED',
      errorMessage: err.message || 'Processing failed',
    });
    writeDiagnosticLog('ERROR', 'INGEST', `Failed "${originalFilename}": ${err.message}`, studioId);
    throw err;
  } finally {
    inFlightDedupe.delete(lockKey);
  }
}

/**
 * In-process background queue worker & camera folder watcher controller
 * optimized for 8 GB RAM / Intel i3 laptops (concurrency 1..2).
 */
class DesktopProcessingController {
  private watchers = new Map<string, { watcher: FSWatcher; folder: string; eventId: string; paused: boolean }>();
  private runningLoops = new Set<string>();
  private pausedStudios = new Set<string>();

  public isStudioQueuePaused(studioId: string): boolean {
    return this.pausedStudios.has(studioId);
  }

  public pauseStudioQueue(studioId: string): void {
    this.pausedStudios.add(studioId);
    writeDiagnosticLog('INFO', 'QUEUE', 'Processing queue paused by studio user', studioId);
  }

  public resumeStudioQueue(studioId: string): void {
    this.pausedStudios.delete(studioId);
    writeDiagnosticLog('INFO', 'QUEUE', 'Processing queue resumed', studioId);
    void this.kickQueue(studioId);
  }

  public async enqueueLocalFile(params: {
    studioId: string;
    eventId: string;
    filePath: string;
  }) {
    const ext = path.extname(params.filePath).toLowerCase();
    if (!SUPPORTED_EXTS.has(ext)) return null;

    const filename = path.basename(params.filePath);
    const stat = fs.statSync(params.filePath);

    const existing = await prisma.processingJob.findFirst({
      where: {
        studioId: params.studioId,
        eventId: params.eventId,
        sourcePath: params.filePath,
        status: { in: ['PENDING', 'PROCESSING'] },
      },
    });
    if (existing) return existing;

    const job = await prisma.processingJob.create({
      data: {
        studioId: params.studioId,
        eventId: params.eventId,
        filename,
        sourcePath: params.filePath,
        fileSize: stat.size,
        stage: 'QUEUED',
        status: 'PENDING',
        progressPct: 0,
      },
    });

    void this.kickQueue(params.studioId);
    return job;
  }

  public async kickQueue(studioId: string): Promise<void> {
    if (this.runningLoops.has(studioId) || this.pausedStudios.has(studioId)) return;
    this.runningLoops.add(studioId);

    try {
      while (!this.pausedStudios.has(studioId)) {
        const nextJob = await prisma.processingJob.findFirst({
          where: { studioId, status: 'PENDING' },
          orderBy: { createdAt: 'asc' },
        });
        if (!nextJob) break;

        if (!nextJob.sourcePath || !fs.existsSync(nextJob.sourcePath)) {
          await prisma.processingJob.update({
            where: { id: nextJob.id },
            data: { status: 'FAILED', stage: 'FAILED', errorMessage: 'Source file no longer exists on disk.' },
          });
          continue;
        }

        try {
          const buf = await fs.promises.readFile(nextJob.sourcePath);
          await processAndIngestPhoto({
            studioId,
            eventId: nextJob.eventId,
            filename: nextJob.filename,
            buffer: buf,
            source: 'WATCHER',
            sourceDevice: 'Camera Tether Watch',
            jobId: nextJob.id,
          });
        } catch (err: any) {
          await prisma.processingJob
            .update({
              where: { id: nextJob.id },
              data: {
                status: 'FAILED',
                stage: 'FAILED',
                attempts: { increment: 1 },
                errorMessage: err.message || 'Processing failed',
              },
            })
            .catch(() => {});
        }
      }
    } finally {
      this.runningLoops.delete(studioId);
    }
  }

  public getWatchStatus(studioId: string) {
    const entry = this.watchers.get(studioId);
    if (!entry) {
      return { watching: false, paused: false, folder: null, eventId: null };
    }
    return {
      watching: true,
      paused: entry.paused,
      folder: entry.folder,
      eventId: entry.eventId,
    };
  }

  public async startWatch(studioId: string, folder: string, eventId: string) {
    await this.stopWatch(studioId);

    const resolvedFolder = path.resolve(folder);
    if (!fs.existsSync(resolvedFolder)) {
      fs.mkdirSync(resolvedFolder, { recursive: true });
    }

    const watcher = chokidar.watch(resolvedFolder, {
      ignored: /(^|[\/\\])\../,
      persistent: true,
      depth: 2,
      usePolling: true,
      interval: 1000,
      binaryInterval: 1500,
      ignorePermissionErrors: true,
      awaitWriteFinish: {
        stabilityThreshold: 1500,
        pollInterval: 400,
      },
    });

    const state = { watcher, folder: resolvedFolder, eventId, paused: false };
    this.watchers.set(studioId, state);

    watcher.on('add', (filePath) => {
      if (state.paused) return;
      void this.enqueueLocalFile({ studioId, eventId: state.eventId, filePath });
    });

    watcher.on('error', (err: any) => {
      if (err?.code === 'EBUSY') return;
      writeDiagnosticLog('WARN', 'WATCHER', err?.message || 'Watcher warning', studioId);
    });

    writeDiagnosticLog('INFO', 'WATCHER', `Started camera watch on ${resolvedFolder} -> event ${eventId}`, studioId);
    return this.getWatchStatus(studioId);
  }

  public setWatchPaused(studioId: string, paused: boolean) {
    const entry = this.watchers.get(studioId);
    if (entry) entry.paused = paused;
    return this.getWatchStatus(studioId);
  }

  public async stopWatch(studioId: string) {
    const entry = this.watchers.get(studioId);
    if (entry) {
      await entry.watcher.close().catch(() => {});
      this.watchers.delete(studioId);
      writeDiagnosticLog('INFO', 'WATCHER', 'Stopped camera watch', studioId);
    }
    return this.getWatchStatus(studioId);
  }

  public async stopAll() {
    for (const studioId of Array.from(this.watchers.keys())) {
      await this.stopWatch(studioId);
    }
  }
}

const g = global as unknown as { vowlensProcessor?: DesktopProcessingController };
export const processingController = g.vowlensProcessor || new DesktopProcessingController();
g.vowlensProcessor = processingController;

export async function importFolderPhotos(params: {
  studioId: string;
  eventId: string;
  folderPath: string;
}): Promise<{ queued: number; skippedUnsupported: number }> {
  const resolved = path.resolve(params.folderPath);
  if (!fs.existsSync(resolved)) {
    throw new Error('Selected folder does not exist.');
  }

  let queued = 0;
  let skippedUnsupported = 0;
  const entries = fs.readdirSync(resolved, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile() || entry.name.startsWith('.')) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!SUPPORTED_EXTS.has(ext)) {
      skippedUnsupported++;
      continue;
    }
    const job = await processingController.enqueueLocalFile({
      studioId: params.studioId,
      eventId: params.eventId,
      filePath: path.join(resolved, entry.name),
    });
    if (job) queued++;
  }
  return { queued, skippedUnsupported };
}
