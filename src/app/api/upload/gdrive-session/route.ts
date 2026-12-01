import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireStudioOrIngestAuth } from '@/lib/auth';
import { GoogleDriveAdapter } from '@/lib/gdrive';
import { EventNotFoundError, resolveTargetEvent } from '@/lib/event-resolver';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioOrIngestAuth(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { eventId: rawEventId, filename, mimeType, fileSize, sha256, skipDuplicateCheck } = body || {};

    if (!filename || typeof filename !== 'string') {
      return NextResponse.json({ error: 'Filename is required' }, { status: 400 });
    }

    const event = await resolveTargetEvent(rawEventId, auth.studioId);

    if (sha256 && !skipDuplicateCheck) {
      const existing = await prisma.photo.findFirst({
        where: { eventId: event.id, studioId: auth.studioId, sha256: String(sha256) },
        select: { id: true, filename: true, faceCount: true },
      });
      if (existing) {
        return NextResponse.json({
          duplicate: true,
          photoId: existing.id,
          photo: existing,
          eventId: event.id,
          eventTitle: event.title,
        });
      }
    }

    if (!(await GoogleDriveAdapter.isConfiguredForStudio(auth.studioId))) {
      return NextResponse.json({
        duplicate: false,
        gdriveConfigured: false,
        eventId: event.id,
        eventTitle: event.title,
      });
    }

    const studio = await prisma.studio.findUnique({
      where: { id: auth.studioId },
      select: { name: true },
    });

    const hierarchy = await GoogleDriveAdapter.ensureEventHierarchy(
      event.title,
      auth.studioId,
      studio?.name || 'Studio'
    );
    const origin = req.headers.get('origin') || undefined;
    const { uploadUrl, safeFilename } = await GoogleDriveAdapter.createResumableUploadSession(
      filename,
      hierarchy.originalsFolderId,
      mimeType || 'image/jpeg',
      fileSize ? Number(fileSize) : undefined,
      origin,
      auth.studioId
    );

    return NextResponse.json({
      duplicate: false,
      gdriveConfigured: true,
      uploadUrl,
      safeFilename,
      eventId: event.id,
      eventTitle: event.title,
    });
  } catch (err: any) {
    if (err instanceof EventNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    console.error('GDrive session error:', err);
    return NextResponse.json(
      { error: 'Failed to create Google Drive upload session' },
      { status: 500 }
    );
  }
}
