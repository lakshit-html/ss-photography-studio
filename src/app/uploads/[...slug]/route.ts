import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import prisma from '@/lib/prisma';
import { getGuestSessionFromRequest, requireAdminFromRequest } from '@/lib/auth';
import { GoogleDriveAdapter } from '@/lib/gdrive';
import { StorageService } from '@/lib/storage';
import { isValidDriveFileId, resolveContainedPath, sanitizeFilenameSegment } from '@/lib/paths';

export const dynamic = 'force-dynamic';

const ALLOWED_PUBLIC_CATEGORIES = new Set(['previews', 'thumbnails', 'branding']);

export async function GET(
  req: NextRequest,
  { params }: { params: { slug: string[] } }
) {
  try {
    const slugParts = params.slug || [];
    if (slugParts.length < 2) {
      return NextResponse.json({ error: 'Invalid asset path' }, { status: 400 });
    }

    const cleanParts = slugParts.map((part) => decodeURIComponent(part));
    const category = cleanParts[1];
    if (!ALLOWED_PUBLIC_CATEGORIES.has(category)) {
      return NextResponse.json({ error: 'Forbidden storage category' }, { status: 403 });
    }

    const eventOrStudioId = sanitizeFilenameSegment(cleanParts[0]);
    const filename = sanitizeFilenameSegment(cleanParts[cleanParts.length - 1]);

    // Branding assets (studio logo) may be shown on guest pages
    if (category === 'branding') {
      const targetPath = resolveContainedPath(StorageService.getPublicBaseDir(), ...cleanParts);
      if (fs.existsSync(targetPath)) {
        const buffer = await fs.promises.readFile(targetPath);
        return new NextResponse(new Uint8Array(buffer), {
          status: 200,
          headers: {
            'Content-Type': filename.endsWith('.png') ? 'image/png' : 'image/jpeg',
            'Cache-Control': 'public, max-age=86400',
          },
        });
      }
      return NextResponse.json({ error: 'Branding asset not found' }, { status: 404 });
    }

    // Verify Photo record and authorization for event previews/thumbnails
    const photo = await prisma.photo.findFirst({
      where: {
        eventId: eventOrStudioId,
        OR: [
          { previewUrl: { contains: filename } },
          { thumbnailUrl: { contains: filename } },
          { filename },
        ],
      },
      include: { event: { include: { guestAccess: true } } },
    });

    const admin = await requireAdminFromRequest(req);
    const studioId = photo?.studioId || photo?.event?.studioId || 'studio_default';
    const isOwnerAdmin = !!(admin && admin.studioId === studioId);

    if (!isOwnerAdmin) {
      if (!photo || !photo.event) {
        return NextResponse.json({ error: 'Image not found' }, { status: 404 });
      }
      const ev = photo.event;
      const ga = ev.guestAccess;
      const accessPaused = ev.guestAccessPaused || ga?.accessPaused;
      const exp = ga?.expiresAt || ev.expiresAt;
      if (!ev.isPublic || ev.status === 'ARCHIVED' || accessPaused || (exp && exp.getTime() < Date.now())) {
        return NextResponse.json({ error: 'Gallery access unavailable' }, { status: 403 });
      }
      const guestSession = await getGuestSessionFromRequest(req);
      const allowBrowse = !!ga?.allowEventWideBrowse;
      const hasMatchedPhoto = !!(
        guestSession &&
        guestSession.eventId === ev.id &&
        guestSession.studioId === studioId &&
        guestSession.photoIds.includes(photo.id)
      );
      if (!hasMatchedPhoto && !allowBrowse) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    }

    const publicPath = resolveContainedPath(StorageService.getPublicBaseDir(), ...cleanParts);
    if (fs.existsSync(publicPath)) {
      const buffer = await fs.promises.readFile(publicPath);
      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          'Content-Type': 'image/jpeg',
          'Cache-Control': 'private, max-age=86400',
        },
      });
    }

    // Fallback to preview/thumbnail Drive file ONLY (never originalUrl!)
    const fallbackDriveId =
      category === 'thumbnails' ? photo?.driveThumbnailFileId : photo?.drivePreviewFileId;
    if (fallbackDriveId && isValidDriveFileId(fallbackDriveId)) {
      if (await GoogleDriveAdapter.isConfiguredForStudio(studioId)) {
        const driveBuf = await GoogleDriveAdapter.downloadFile(fallbackDriveId, studioId);
        return new NextResponse(new Uint8Array(driveBuf), {
          status: 200,
          headers: {
            'Content-Type': 'image/jpeg',
            'Cache-Control': 'private, max-age=86400',
          },
        });
      }
    }

    return NextResponse.json({ error: 'Image not found' }, { status: 404 });
  } catch (err: any) {
    console.error('Uploads route error:', err);
    return NextResponse.json({ error: 'Failed to retrieve image' }, { status: 500 });
  }
}
