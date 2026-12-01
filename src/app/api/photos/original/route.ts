import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import prisma from '@/lib/prisma';
import { getGuestSessionFromRequest, requireAdminFromRequest } from '@/lib/auth';
import { StorageService } from '@/lib/storage';
import {
  getLegacyPrivateDir,
  isValidIdentifier,
  resolveContainedPath,
  sanitizeFilenameSegment,
  sanitizeHeaderFilename,
} from '@/lib/paths';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const eventId = req.nextUrl.searchParams.get('event');
    const filename = req.nextUrl.searchParams.get('file');

    if (!eventId || !filename || !isValidIdentifier(eventId)) {
      return NextResponse.json({ error: 'Invalid event or file parameter' }, { status: 400 });
    }

    const sanitizedFilename = sanitizeFilenameSegment(filename);
    const sanitizedEventId = sanitizeFilenameSegment(eventId);

    const event = await prisma.event.findUnique({
      where: { id: sanitizedEventId },
      include: { guestAccess: true },
    });
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const studioId = event.studioId || 'studio_default';
    const photo = await prisma.photo.findFirst({
      where: {
        eventId: event.id,
        studioId,
        OR: [
          { originalUrl: { contains: sanitizedFilename } },
          { filename: sanitizedFilename },
        ],
      },
    });
    if (!photo) {
      return NextResponse.json({ error: 'Photo record not found for this event' }, { status: 404 });
    }

    const admin = await requireAdminFromRequest(req);
    const isOwnerAdmin = !!(admin && admin.studioId === studioId);

    if (!isOwnerAdmin) {
      const ga = event.guestAccess;
      const accessPaused = event.guestAccessPaused || ga?.accessPaused;
      const exp = ga?.expiresAt || event.expiresAt;
      if (!event.isPublic || event.status === 'ARCHIVED' || accessPaused || (exp && exp.getTime() < Date.now())) {
        return NextResponse.json({ error: 'Event access unavailable' }, { status: 403 });
      }
      if (!event.allowGuestDownloads || !(ga?.allowMatchDownloads ?? true)) {
        return NextResponse.json({ error: 'Photo downloads are disabled for this event.' }, { status: 403 });
      }
      if (event.downloadWatermarkedOnly || ga?.allowOriginalDownloads === false) {
        return NextResponse.json(
          { error: 'Original un-watermarked downloads are restricted to studio administrators.' },
          { status: 403 }
        );
      }

      const guestSession = await getGuestSessionFromRequest(req);
      const allowBrowse = !!ga?.allowEventWideBrowse;
      const hasMatchedPhoto = !!(
        guestSession &&
        guestSession.eventId === event.id &&
        guestSession.studioId === studioId &&
        guestSession.photoIds.includes(photo.id)
      );
      if (!hasMatchedPhoto && !allowBrowse) {
        return NextResponse.json(
          { error: 'Please complete a selfie search to access matched photos.' },
          { status: 403 }
        );
      }
    }

    const candidates = [
      resolveContainedPath(StorageService.getPrivateBaseDir(), sanitizedEventId, 'originals', sanitizedFilename),
      resolveContainedPath(getLegacyPrivateDir(), sanitizedEventId, sanitizedFilename),
    ];

    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        const fileBuffer = await fs.promises.readFile(filePath);
        const downloadName = sanitizeHeaderFilename(photo.filename || sanitizedFilename);
        return new NextResponse(new Uint8Array(fileBuffer), {
          status: 200,
          headers: {
            'Content-Type': 'image/jpeg',
            'Content-Disposition': `attachment; filename="${downloadName}"`,
            'Cache-Control': 'private, max-age=3600',
          },
        });
      }
    }

    return NextResponse.json({ error: 'Original photo file not found in local storage' }, { status: 404 });
  } catch (err: any) {
    console.error('Original photo download error:', err);
    return NextResponse.json({ error: 'Failed to stream photo' }, { status: 500 });
  }
}
