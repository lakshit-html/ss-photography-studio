import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import prisma from '@/lib/prisma';
import { getGuestSessionFromRequest, requireAdminFromRequest } from '@/lib/auth';
import { GoogleDriveAdapter } from '@/lib/gdrive';
import { StorageService } from '@/lib/storage';
import {
  isValidDriveFileId,
  isValidIdentifier,
  resolveContainedPath,
  sanitizeFilenameSegment,
  sanitizeHeaderFilename,
} from '@/lib/paths';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: { fileId: string } }
) {
  try {
    const { fileId } = params;
    if (!fileId || !isValidDriveFileId(fileId)) {
      return NextResponse.json({ error: 'Invalid Google Drive fileId' }, { status: 400 });
    }

    // Look up Photo record in DB to enforce strict ownership, event isolation, and permission tier
    const photo = await prisma.photo.findFirst({
      where: {
        OR: [
          { driveOriginalFileId: fileId },
          { drivePreviewFileId: fileId },
          { driveThumbnailFileId: fileId },
          { originalUrl: { contains: `/api/photos/gdrive/${fileId}` } },
          { previewUrl: { contains: `/api/photos/gdrive/${fileId}` } },
          { thumbnailUrl: { contains: `/api/photos/gdrive/${fileId}` } },
        ],
      },
      include: {
        event: { include: { guestAccess: true } },
      },
    });

    if (!photo || !photo.event) {
      return NextResponse.json({ error: 'Photo not found or not authorized' }, { status: 404 });
    }

    const studioId = photo.studioId || photo.event.studioId || 'studio_default';
    const isOriginalAsset =
      photo.driveOriginalFileId === fileId ||
      photo.originalUrl.includes(`/api/photos/gdrive/${fileId}`);
    const category: 'originals' | 'previews' | 'thumbnails' = isOriginalAsset
      ? 'originals'
      : photo.driveThumbnailFileId === fileId || photo.thumbnailUrl.includes(fileId)
        ? 'thumbnails'
        : 'previews';

    const admin = await requireAdminFromRequest(req);
    const isOwnerAdmin = !!(admin && admin.studioId === studioId);

    if (!isOwnerAdmin) {
      const ev = photo.event;
      const ga = ev.guestAccess;
      const accessPaused = ev.guestAccessPaused || ga?.accessPaused;
      const exp = ga?.expiresAt || ev.expiresAt;
      if (!ev.isPublic || ev.status === 'ARCHIVED' || accessPaused || (exp && exp.getTime() < Date.now())) {
        return NextResponse.json({ error: 'Event gallery access unavailable' }, { status: 403 });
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
        return NextResponse.json(
          { error: 'Please scan your selfie in this event gallery to access matched photographs.' },
          { status: 403 }
        );
      }

      if (isOriginalAsset) {
        const allowDownloads = ga?.allowMatchDownloads ?? ev.allowGuestDownloads;
        const allowOriginals = allowDownloads && !ev.downloadWatermarkedOnly && (ga?.allowOriginalDownloads ?? true);
        if (!allowOriginals) {
          return NextResponse.json(
            { error: 'High-resolution original downloads are disabled for guests.' },
            { status: 403 }
          );
        }
      }
    }

    const downloadName = sanitizeHeaderFilename(photo.filename);

    // Try verified local cache first for fast desktop/venue response
    if (isValidIdentifier(photo.eventId)) {
      try {
        const sourceUrl = isOriginalAsset
          ? photo.originalUrl
          : category === 'thumbnails'
            ? photo.thumbnailUrl
            : photo.previewUrl;
        const urlObj = new URL(sourceUrl, 'http://localhost');
        const urlFile = urlObj.searchParams.get('file');
        if (urlFile) {
          const safeUrlFile = sanitizeFilenameSegment(urlFile);
          const candidate =
            category === 'originals'
              ? resolveContainedPath(StorageService.getPrivateBaseDir(), photo.eventId, 'originals', safeUrlFile)
              : resolveContainedPath(StorageService.getPublicBaseDir(), photo.eventId, category, safeUrlFile);

          if (fs.existsSync(candidate)) {
            const diskBuffer = await fs.promises.readFile(candidate);
            return new NextResponse(new Uint8Array(diskBuffer), {
              status: 200,
              headers: {
                'Content-Type': 'image/jpeg',
                'Cache-Control': isOriginalAsset ? 'private, max-age=3600' : 'private, max-age=86400',
                'Content-Disposition': isOriginalAsset
                  ? `attachment; filename="${downloadName}"`
                  : 'inline',
              },
            });
          }
        }
      } catch {
        // Fallback to Drive stream
      }
    }

    if (!(await GoogleDriveAdapter.isConfiguredForStudio(studioId))) {
      return NextResponse.json({ error: 'Studio Google Drive is currently disconnected' }, { status: 503 });
    }

    const driveResponse = await GoogleDriveAdapter.streamFile(fileId, studioId);
    const headers: Record<string, string> = {
      'Content-Type': driveResponse.headers.get('content-type') || 'image/jpeg',
      'Cache-Control': isOriginalAsset ? 'private, max-age=3600' : 'private, max-age=86400',
      'Content-Disposition': isOriginalAsset
        ? `attachment; filename="${downloadName}"`
        : 'inline',
    };
    const contentLen = driveResponse.headers.get('content-length');
    if (contentLen) headers['Content-Length'] = contentLen;

    return new NextResponse(driveResponse.body, {
      status: 200,
      headers,
    });
  } catch (err: any) {
    console.error('Google Drive photo route error:', err);
    return NextResponse.json({ error: 'Failed to retrieve photograph' }, { status: 500 });
  }
}
