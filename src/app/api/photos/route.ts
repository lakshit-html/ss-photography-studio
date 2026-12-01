import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireStudioOrIngestAuth, writeAuditLog } from '@/lib/auth';
import { StorageService } from '@/lib/storage';
import { isValidDriveFileId } from '@/lib/paths';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireStudioOrIngestAuth(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const eventId = req.nextUrl.searchParams.get('eventId');
    const rawLimit = parseInt(req.nextUrl.searchParams.get('limit') || '50', 10);
    const rawPage = parseInt(req.nextUrl.searchParams.get('page') || '1', 10);
    const limit = Math.min(100, Math.max(1, Number.isFinite(rawLimit) ? rawLimit : 50));
    const page = Math.max(1, Number.isFinite(rawPage) ? rawPage : 1);

    const where: any = { studioId: auth.studioId };
    if (eventId) where.eventId = eventId;

    const [photos, total] = await Promise.all([
      prisma.photo.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          event: {
            select: { id: true, title: true, slug: true },
          },
        },
      }),
      prisma.photo.count({ where }),
    ]);

    return NextResponse.json({
      photos: photos.map((p) => ({
        id: p.id,
        filename: p.filename,
        previewUrl: p.previewUrl,
        thumbnailUrl: p.thumbnailUrl,
        originalUrl: p.originalUrl,
        fileSize: p.fileSize,
        width: p.width,
        height: p.height,
        format: p.format,
        faceCount: p.faceCount,
        source: p.source,
        uploadStatus: p.uploadStatus,
        createdAt: p.createdAt,
        event: p.event,
      })),
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err: any) {
    console.error('Fetch photos error:', err);
    return NextResponse.json({ error: 'Failed to fetch photos' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireStudioOrIngestAuth(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { id, filename, eventId, deleteDrive } = body || {};

    if (!id && (!filename || !eventId)) {
      return NextResponse.json(
        { error: 'Photo id, or both filename and eventId, are required' },
        { status: 400 }
      );
    }

    let photosToDelete: any[] = [];

    if (id) {
      const photo = await prisma.photo.findFirst({
        where: { id, studioId: auth.studioId },
      });
      if (photo) photosToDelete.push(photo);
    } else if (filename && eventId) {
      const ev = await prisma.event.findFirst({
        where: {
          studioId: auth.studioId,
          OR: [{ id: eventId }, { slug: eventId }],
        },
        select: { id: true },
      });
      if (ev) {
        photosToDelete = await prisma.photo.findMany({
          where: { studioId: auth.studioId, eventId: ev.id, filename },
        });
      }
    }

    if (photosToDelete.length === 0) {
      return NextResponse.json({ error: 'Photo not found', deletedCount: 0 }, { status: 404 });
    }

    let deletedCount = 0;
    const deletedIds: string[] = [];

    for (const photo of photosToDelete) {
      if (deleteDrive !== false) {
        await StorageService.deleteFile(photo.originalUrl, auth.studioId);
        await StorageService.deleteFile(photo.previewUrl, auth.studioId);
        await StorageService.deleteFile(photo.thumbnailUrl, auth.studioId);
      }

      await prisma.event
        .update({
          where: { id: photo.eventId },
          data: {
            usedStorageBytes: {
              decrement: BigInt(photo.fileSize),
            },
          },
        })
        .catch(() => {});

      await prisma.photo.delete({ where: { id: photo.id } });
      deletedCount++;
      deletedIds.push(photo.id);
    }

    await writeAuditLog({
      studioId: auth.studioId,
      actorEmail: auth.actorEmail,
      action: 'PHOTO_DELETED',
      entityType: 'Photo',
      entityId: deletedIds.join(','),
    });

    return NextResponse.json({ success: true, deletedCount, deletedIds });
  } catch (err: any) {
    console.error('Delete photo error:', err);
    return NextResponse.json({ error: 'Failed to delete photo' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireStudioOrIngestAuth(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id, originalDriveFileId, originalSafeFilename } = await req.json();
    if (!id || !originalDriveFileId || !isValidDriveFileId(originalDriveFileId)) {
      return NextResponse.json(
        { error: 'Valid photo id and originalDriveFileId are required' },
        { status: 400 }
      );
    }

    const photo = await prisma.photo.findFirst({
      where: { id, studioId: auth.studioId },
    });
    if (!photo) {
      return NextResponse.json({ error: 'Photo not found' }, { status: 404 });
    }

    if (photo.originalUrl && !photo.originalUrl.includes(originalDriveFileId)) {
      await StorageService.deleteFile(photo.originalUrl, auth.studioId).catch(() => {});
    }

    const safeName =
      typeof originalSafeFilename === 'string' && originalSafeFilename.trim()
        ? originalSafeFilename.replace(/[^a-zA-Z0-9._-]/g, '_')
        : `${Date.now()}_${photo.filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const newOriginalUrl = `/api/photos/gdrive/${encodeURIComponent(originalDriveFileId)}?event=${encodeURIComponent(photo.eventId)}&cat=originals&file=${encodeURIComponent(safeName)}`;

    await prisma.photo.update({
      where: { id: photo.id },
      data: {
        originalUrl: newOriginalUrl,
        driveOriginalFileId: originalDriveFileId,
        uploadStatus: 'SYNCED',
      },
    });

    return NextResponse.json({ success: true, photoId: photo.id, originalUrl: newOriginalUrl });
  } catch (err: any) {
    console.error('Patch photo original error:', err);
    return NextResponse.json({ error: 'Failed to upgrade original photo' }, { status: 500 });
  }
}
