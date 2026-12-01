import os from 'os';
import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdminFromRequest } from '@/lib/auth';
import { FaceRecognitionService } from '@/lib/face-recognition';
import { GoogleDriveAdapter } from '@/lib/gdrive';
import { readRecentDiagnosticLogs } from '@/lib/logger';
import { getWritableDataDir, getLogsDir, getBackupsDir } from '@/lib/paths';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = await requireAdminFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [aiHealth, driveHealth, eventCount, photoCount, faceCount, auditLogs, recentJobs] =
    await Promise.all([
      FaceRecognitionService.getEngineHealth(),
      GoogleDriveAdapter.checkHealth(session.studioId),
      prisma.event.count({ where: { studioId: session.studioId } }),
      prisma.photo.count({ where: { studioId: session.studioId } }),
      prisma.faceEmbedding.count({ where: { studioId: session.studioId } }),
      prisma.auditLog.findMany({
        where: { studioId: session.studioId },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
      prisma.processingJob.findMany({
        where: { studioId: session.studioId },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ]);

  const mem = process.memoryUsage();
  const report = {
    generatedAt: new Date().toISOString(),
    product: 'VowLens Studio',
    version: '1.0.0',
    studioId: session.studioId,
    environment: {
      nodeVersion: process.version,
      platform: `${os.type()} ${os.release()} (${os.arch()})`,
      desktopMode: process.env.VOWLENS_DESKTOP === 'true',
      dataDir: getWritableDataDir(),
      logsDir: getLogsDir(),
      backupsDir: getBackupsDir(),
      processRssMB: Number((mem.rss / 1048576).toFixed(2)),
      processHeapUsedMB: Number((mem.heapUsed / 1048576).toFixed(2)),
    },
    aiEngine: aiHealth,
    googleDrive: driveHealth,
    databaseCounts: {
      events: eventCount,
      photos: photoCount,
      faceEmbeddings: faceCount,
    },
    recentLogs: readRecentDiagnosticLogs(80, session.studioId),
    recentAuditEvents: auditLogs,
    recentJobs,
  };

  if (req.nextUrl.searchParams.get('download') === '1') {
    return new NextResponse(JSON.stringify(report, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="vowlens-diagnostics-${session.studioId}.json"`,
      },
    });
  }

  return NextResponse.json(report);
}
