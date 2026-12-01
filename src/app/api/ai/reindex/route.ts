import fs from 'fs';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdminFromRequest, writeAuditLog } from '@/lib/auth';
import { FaceRecognitionService } from '@/lib/face-recognition';
import { GoogleDriveAdapter } from '@/lib/gdrive';
import { createStudioBackup } from '@/lib/backup';
import { StorageService } from '@/lib/storage';
import { resolveContainedPath, sanitizeFilenameSegment, isValidIdentifier } from '@/lib/paths';
import { writeDiagnosticLog } from '@/lib/logger';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const session = await requireAdminFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const eventId = req.nextUrl.searchParams.get('eventId');
  const whereEvent = eventId ? { id: eventId, studioId: session.studioId } : { studioId: session.studioId };

  const [events, health] = await Promise.all([
    prisma.event.findMany({
      where: whereEvent,
      select: {
        id: true,
        title: true,
        _count: { select: { photos: true } },
      },
    }),
    FaceRecognitionService.getEngineHealth(),
  ]);

  const embeddingCounts = await prisma.faceEmbedding.groupBy({
    by: ['eventId'],
    where: { studioId: session.studioId },
    _count: { id: true },
  });
  const countMap = new Map(embeddingCounts.map((r) => [r.eventId, r._count.id]));

  return NextResponse.json({
    health,
    events: events.map((e) => ({
      id: e.id,
      title: e.title,
      photoCount: e._count.photos,
      faceCount: countMap.get(e.id) || 0,
    })),
  });
}

export async function POST(req: NextRequest) {
  const session = await requireAdminFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await req.json();
    const dryRun = body?.dryRun !== false && body?.apply !== true;
    const eventId = typeof body?.eventId === 'string' && body.eventId.trim() ? body.eventId.trim() : undefined;
    const photoIds = Array.isArray(body?.photoIds) ? body.photoIds.filter((x: any) => typeof x === 'string') : undefined;

    const whereClause: any = { studioId: session.studioId };
    if (eventId) whereClause.eventId = eventId;
    if (photoIds && photoIds.length > 0) whereClause.id = { in: photoIds };

    const photos = await prisma.photo.findMany({
      where: whereClause,
      orderBy: { createdAt: 'asc' },
    });

    if (dryRun) {
      return NextResponse.json({
        dryRun: true,
        photosToEvaluate: photos.length,
        message: `Dry-run complete: ${photos.length} photo(s) would be evaluated after automatic backup.`,
      });
    }

    // Mandatory verified backup before modifying any stored embeddings
    const backup = await createStudioBackup(session.studioId, 'pre-reindex');

    let processed = 0;
    let updatedFaces = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (const photo of photos) {
      try {
        let buffer: Buffer | null = null;

        // 1. Try local original or preview on disk
        if (isValidIdentifier(photo.eventId)) {
          const safeName = sanitizeFilenameSegment(photo.filename);
          const origDir = resolveContainedPath(StorageService.getPrivateBaseDir(), photo.eventId, 'originals');
          if (fs.existsSync(origDir)) {
            const match = fs
              .readdirSync(origDir)
              .find((f) => f === safeName || f.endsWith(`_${safeName}`));
            if (match) {
              buffer = await fs.promises.readFile(resolveContainedPath(origDir, match));
            }
          }
        }

        // 2. Try Google Drive preview/original if not on local disk
        if (!buffer && photo.drivePreviewFileId && (await GoogleDriveAdapter.isConfiguredForStudio(session.studioId))) {
          buffer = await GoogleDriveAdapter.downloadFile(photo.drivePreviewFileId, session.studioId);
        } else if (!buffer && photo.driveOriginalFileId && (await GoogleDriveAdapter.isConfiguredForStudio(session.studioId))) {
          buffer = await GoogleDriveAdapter.downloadFile(photo.driveOriginalFileId, session.studioId);
        }

        if (!buffer) {
          skipped++;
          continue;
        }

        const detectedFaces = await FaceRecognitionService.detectFaces(buffer);

        await prisma.$transaction([
          prisma.faceEmbedding.deleteMany({
            where: { photoId: photo.id, studioId: session.studioId },
          }),
          ...(detectedFaces.length > 0
            ? [
                prisma.faceEmbedding.createMany({
                  data: detectedFaces.map((f) => ({
                    studioId: session.studioId,
                    photoId: photo.id,
                    eventId: photo.eventId,
                    indexVersion: (photo.indexVersion || 1) + 1,
                    boundingBox: JSON.stringify(f.boundingBox),
                    embedding: JSON.stringify(f.embedding),
                    confidence: f.confidence,
                  })),
                }),
              ]
            : []),
          prisma.photo.update({
            where: { id: photo.id },
            data: {
              faceCount: detectedFaces.length,
              indexVersion: (photo.indexVersion || 1) + 1,
            },
          }),
        ]);

        processed++;
        updatedFaces += detectedFaces.length;
      } catch (pErr: any) {
        errors.push(`${photo.filename}: ${pErr.message}`);
      }
    }

    await writeAuditLog({
      studioId: session.studioId,
      actorEmail: session.email,
      action: 'AI_REINDEX_COMPLETED',
      details: `Processed ${processed}, Faces ${updatedFaces}, Skipped ${skipped}, Backup ${backup.filename}`,
    });
    writeDiagnosticLog('INFO', 'REINDEX', `Reindexed ${processed} photos (${updatedFaces} faces)`, session.studioId);

    return NextResponse.json({
      success: true,
      dryRun: false,
      backupFilename: backup.filename,
      totalEvaluated: photos.length,
      processed,
      updatedFaces,
      skipped,
      errors,
    });
  } catch (err: any) {
    console.error('Reindex error:', err);
    return NextResponse.json({ error: err.message || 'Reindexing failed.' }, { status: 500 });
  }
}
