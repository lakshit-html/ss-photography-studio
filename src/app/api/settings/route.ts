import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdminFromRequest, writeAuditLog } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = await requireAdminFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [studio, settings, storageConfig, watermark] = await Promise.all([
    prisma.studio.findUnique({
      where: { id: session.studioId },
      select: {
        id: true,
        name: true,
        slug: true,
        ownerName: true,
        email: true,
        phone: true,
        location: true,
        logoUrl: true,
      },
    }),
    prisma.studioSettings.findUnique({ where: { studioId: session.studioId } }),
    prisma.storageConfiguration.findUnique({ where: { studioId: session.studioId } }),
    prisma.watermarkSettings.findFirst({ where: { studioId: session.studioId } }),
  ]);

  return NextResponse.json({ studio, settings, storageConfig, watermark });
}

export async function PUT(req: NextRequest) {
  const session = await requireAdminFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await req.json();

    if (body.settings) {
      const s = body.settings;
      const threshold = Math.min(0.75, Math.max(0.34, Number(s.faceMatchThreshold ?? 0.42)));
      const concurrency = Math.min(2, Math.max(1, Math.round(Number(s.maxConcurrentJobs ?? 1))));
      const stability = Math.min(10000, Math.max(500, Math.round(Number(s.fileStabilityMs ?? 1500))));

      await prisma.studioSettings.upsert({
        where: { studioId: session.studioId },
        update: {
          cameraWatchDir: typeof s.cameraWatchDir === 'string' ? s.cameraWatchDir.trim() : undefined,
          cameraAutoStart: s.cameraAutoStart !== undefined ? !!s.cameraAutoStart : undefined,
          fileStabilityMs: stability,
          defaultEventId: typeof s.defaultEventId === 'string' ? s.defaultEventId || null : undefined,
          faceMatchThreshold: threshold,
          maxConcurrentJobs: concurrency,
          notifyOnUploadError: s.notifyOnUploadError !== undefined ? !!s.notifyOnUploadError : undefined,
          notifyOnProcessError: s.notifyOnProcessError !== undefined ? !!s.notifyOnProcessError : undefined,
          notifyOnDriveError: s.notifyOnDriveError !== undefined ? !!s.notifyOnDriveError : undefined,
          notifyOnCompletion: s.notifyOnCompletion !== undefined ? !!s.notifyOnCompletion : undefined,
          backupDir: typeof s.backupDir === 'string' ? s.backupDir.trim() : undefined,
          autoBackupEnabled: s.autoBackupEnabled !== undefined ? !!s.autoBackupEnabled : undefined,
          language: typeof s.language === 'string' ? s.language.slice(0, 10) : undefined,
        },
        create: {
          studioId: session.studioId,
          faceMatchThreshold: threshold,
          maxConcurrentJobs: concurrency,
          fileStabilityMs: stability,
        },
      });
    }

    if (body.storageConfig) {
      const st = body.storageConfig;
      await prisma.storageConfiguration.upsert({
        where: { studioId: session.studioId },
        update: {
          provider: st.provider === 'local' ? 'local' : 'gdrive',
          preserveExif: st.preserveExif !== undefined ? !!st.preserveExif : undefined,
          previewMaxWidth: Math.min(3840, Math.max(800, Number(st.previewMaxWidth ?? 1920))),
          thumbnailWidth: Math.min(1000, Math.max(300, Number(st.thumbnailWidth ?? 600))),
          uploadOriginalsDrive: st.uploadOriginalsDrive !== undefined ? !!st.uploadOriginalsDrive : undefined,
          uploadPreviewsDrive: st.uploadPreviewsDrive !== undefined ? !!st.uploadPreviewsDrive : undefined,
        },
        create: {
          studioId: session.studioId,
          provider: st.provider === 'local' ? 'local' : 'gdrive',
        },
      });
    }

    await writeAuditLog({
      studioId: session.studioId,
      actorEmail: session.email,
      action: 'SETTINGS_UPDATED',
    });

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('Settings update error:', err);
    return NextResponse.json({ error: 'Failed to save settings.' }, { status: 500 });
  }
}
