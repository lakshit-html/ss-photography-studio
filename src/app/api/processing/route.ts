import fs from 'fs';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdminFromRequest, writeAuditLog } from '@/lib/auth';
import {
  importFolderPhotos,
  processingController,
  processAndIngestPhoto,
} from '@/lib/processing-engine';
import { resolveTargetEvent } from '@/lib/event-resolver';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = await requireAdminFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [jobs, countsRaw, settings] = await Promise.all([
    prisma.processingJob.findMany({
      where: { studioId: session.studioId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.processingJob.groupBy({
      by: ['status'],
      where: { studioId: session.studioId },
      _count: { status: true },
    }),
    prisma.studioSettings.findUnique({ where: { studioId: session.studioId } }),
  ]);

  const counts: Record<string, number> = {
    PENDING: 0,
    PROCESSING: 0,
    COMPLETED: 0,
    FAILED: 0,
    PAUSED: 0,
    CANCELLED: 0,
  };
  for (const row of countsRaw) {
    counts[row.status] = row._count.status;
  }

  return NextResponse.json({
    queuePaused: processingController.isStudioQueuePaused(session.studioId),
    watchStatus: processingController.getWatchStatus(session.studioId),
    configuredWatchDir: settings?.cameraWatchDir || path.resolve(process.cwd(), 'tether_inbox'),
    counts,
    jobs,
  });
}

export async function POST(req: NextRequest) {
  const session = await requireAdminFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await req.json();
    const action = body?.action as string;

    if (action === 'PAUSE_QUEUE') {
      processingController.pauseStudioQueue(session.studioId);
      return NextResponse.json({ success: true, queuePaused: true });
    }

    if (action === 'RESUME_QUEUE') {
      processingController.resumeStudioQueue(session.studioId);
      return NextResponse.json({ success: true, queuePaused: false });
    }

    if (action === 'RETRY_JOB' && body.jobId) {
      const updated = await prisma.processingJob.updateMany({
        where: { id: body.jobId, studioId: session.studioId },
        data: { status: 'PENDING', stage: 'QUEUED', errorMessage: null },
      });
      if (updated.count === 0) return NextResponse.json({ error: 'Job not found' }, { status: 404 });
      void processingController.kickQueue(session.studioId);
      return NextResponse.json({ success: true });
    }

    if (action === 'CANCEL_JOB' && body.jobId) {
      await prisma.processingJob.updateMany({
        where: { id: body.jobId, studioId: session.studioId, status: { in: ['PENDING', 'PAUSED'] } },
        data: { status: 'CANCELLED', stage: 'CANCELLED' },
      });
      return NextResponse.json({ success: true });
    }

    if (action === 'CLEAR_COMPLETED') {
      const deleted = await prisma.processingJob.deleteMany({
        where: { studioId: session.studioId, status: { in: ['COMPLETED', 'CANCELLED'] } },
      });
      return NextResponse.json({ success: true, cleared: deleted.count });
    }

    if (action === 'START_WATCH') {
      const event = await resolveTargetEvent(body.eventId, session.studioId);
      const settings = await prisma.studioSettings.findUnique({ where: { studioId: session.studioId } });
      const folder =
        (typeof body.folder === 'string' && body.folder.trim()) ||
        settings?.cameraWatchDir ||
        path.resolve(process.cwd(), 'tether_inbox');

      await prisma.studioSettings.upsert({
        where: { studioId: session.studioId },
        update: { cameraWatchDir: folder, defaultEventId: event.id },
        create: { studioId: session.studioId, cameraWatchDir: folder, defaultEventId: event.id },
      });

      const status = await processingController.startWatch(session.studioId, folder, event.id);
      await writeAuditLog({
        studioId: session.studioId,
        actorEmail: session.email,
        action: 'CAMERA_WATCH_STARTED',
        entityType: 'Event',
        entityId: event.id,
        details: folder,
      });
      return NextResponse.json({ success: true, watchStatus: status });
    }

    if (action === 'STOP_WATCH') {
      const status = await processingController.stopWatch(session.studioId);
      return NextResponse.json({ success: true, watchStatus: status });
    }

    if (action === 'PAUSE_WATCH') {
      return NextResponse.json({
        success: true,
        watchStatus: processingController.setWatchPaused(session.studioId, true),
      });
    }

    if (action === 'RESUME_WATCH') {
      return NextResponse.json({
        success: true,
        watchStatus: processingController.setWatchPaused(session.studioId, false),
      });
    }

    if (action === 'IMPORT_FOLDER') {
      const event = await resolveTargetEvent(body.eventId, session.studioId);
      const folderPath = typeof body.folder === 'string' ? body.folder.trim() : '';
      if (!folderPath) {
        return NextResponse.json({ error: 'Folder path is required.' }, { status: 400 });
      }
      const res = await importFolderPhotos({
        studioId: session.studioId,
        eventId: event.id,
        folderPath,
      });
      return NextResponse.json({ success: true, ...res });
    }

    if (action === 'TEST_IMPORT') {
      const event = await resolveTargetEvent(body.eventId, session.studioId);
      const fixturePath = path.resolve(process.cwd(), 'tests', 'fixtures', 'person1_a.jpg');
      if (!fs.existsSync(fixturePath)) {
        return NextResponse.json({ error: 'Sample portrait fixture not found.' }, { status: 404 });
      }
      const rawBuf = fs.readFileSync(fixturePath);
      const result = await processAndIngestPhoto({
        studioId: session.studioId,
        eventId: event.id,
        filename: `test_import_${Date.now()}.jpg`,
        buffer: rawBuf,
        source: 'MANUAL',
        sourceDevice: 'Studio Test Import',
      });
      return NextResponse.json({ success: true, result });
    }

    return NextResponse.json({ error: 'Unknown processing action.' }, { status: 400 });
  } catch (err: any) {
    console.error('Processing control error:', err);
    return NextResponse.json({ error: err.message || 'Processing action failed.' }, { status: 500 });
  }
}
