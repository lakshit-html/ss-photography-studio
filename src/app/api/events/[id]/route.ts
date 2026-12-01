import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdminFromRequest, writeAuditLog } from '@/lib/auth';
import { StorageService } from '@/lib/storage';

export const dynamic = 'force-dynamic';

const VALID_STATUSES = new Set(['SETUP', 'IMPORTING', 'PROCESSING', 'ACTIVE', 'COMPLETED', 'ARCHIVED']);

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const admin = await requireAdminFromRequest(req);

    const event = await prisma.event.findFirst({
      where: {
        OR: [{ id }, { slug: id }],
      },
      include: {
        guestAccess: true,
        _count: { select: { photos: true } },
      },
    });

    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const isOwnerAdmin = !!(admin && admin.studioId === (event.studioId || 'studio_default'));

    // Metadata export for authenticated owning studio
    if (isOwnerAdmin && req.nextUrl.searchParams.get('export') === 'metadata') {
      const photos = await prisma.photo.findMany({
        where: { eventId: event.id, studioId: admin!.studioId },
        select: {
          id: true,
          filename: true,
          fileSize: true,
          width: true,
          height: true,
          format: true,
          sha256: true,
          faceCount: true,
          source: true,
          uploadStatus: true,
          driveOriginalFileId: true,
          createdAt: true,
        },
      });
      const exportDoc = {
        exportedAt: new Date().toISOString(),
        event: {
          id: event.id,
          title: event.title,
          slug: event.slug,
          eventType: event.eventType,
          eventDate: event.eventDate,
          location: event.location,
          status: event.status,
          photoCount: photos.length,
        },
        photos,
      };
      return new NextResponse(JSON.stringify(exportDoc, null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Content-Disposition': `attachment; filename="${event.slug}-metadata.json"`,
        },
      });
    }

    const studio = await prisma.studio.findUnique({
      where: { id: event.studioId || 'studio_default' },
      select: { name: true, logoUrl: true },
    });

    const faceCount = await prisma.faceEmbedding.count({
      where: { eventId: event.id, studioId: event.studioId || 'studio_default' },
    });

    if (isOwnerAdmin) {
      const photos = await prisma.photo.findMany({
        where: { eventId: event.id, studioId: admin!.studioId },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          filename: true,
          originalUrl: true,
          previewUrl: true,
          thumbnailUrl: true,
          fileSize: true,
          width: true,
          height: true,
          faceCount: true,
          source: true,
          uploadStatus: true,
          createdAt: true,
        },
      });
      return NextResponse.json({
        id: event.id,
        studioId: event.studioId,
        studioName: studio?.name || 'VowLens Studio',
        studioLogoUrl: studio?.logoUrl || null,
        title: event.title,
        slug: event.slug,
        eventType: event.eventType,
        brideName: event.brideName,
        groomName: event.groomName,
        eventDate: event.eventDate,
        location: event.location,
        coverPhoto: event.coverPhoto,
        description: event.description,
        isPublic: event.isPublic,
        status: event.status,
        allowGuestDownloads: event.allowGuestDownloads,
        downloadWatermarkedOnly: event.downloadWatermarkedOnly,
        guestAccessPaused: event.guestAccessPaused,
        expiresAt: event.expiresAt,
        usedStorageBytes: Number(event.usedStorageBytes),
        qrCodeDataUrl: event.qrCodeDataUrl,
        photoCount: event._count.photos,
        faceCount,
        guestAccess: event.guestAccess,
        photos,
      });
    }

    // Public Guest Check
    const accessPaused = event.guestAccessPaused || event.guestAccess?.accessPaused;
    const effectiveExpiry = event.guestAccess?.expiresAt || event.expiresAt;
    const isExpired = !!(effectiveExpiry && effectiveExpiry.getTime() < Date.now());

    if (!event.isPublic || event.status === 'ARCHIVED') {
      return NextResponse.json({ error: 'This gallery is private or archived.' }, { status: 403 });
    }
    if (accessPaused) {
      return NextResponse.json({ error: 'Guest access for this event is currently paused by the studio.' }, { status: 403 });
    }
    if (isExpired) {
      return NextResponse.json({ error: 'This wedding gallery link has expired.' }, { status: 410 });
    }

    const allowEventWideBrowse = !!event.guestAccess?.allowEventWideBrowse;
    const allowMatchDownloads =
      event.guestAccess?.allowMatchDownloads ?? event.allowGuestDownloads;
    const allowOriginalDownloads =
      allowMatchDownloads &&
      !event.downloadWatermarkedOnly &&
      (event.guestAccess?.allowOriginalDownloads ?? true);

    const photos = allowEventWideBrowse
      ? await prisma.photo.findMany({
          where: { eventId: event.id },
          orderBy: { createdAt: 'desc' },
          take: 120,
          select: {
            id: true,
            filename: true,
            previewUrl: true,
            thumbnailUrl: true,
            fileSize: true,
            width: true,
            height: true,
            faceCount: true,
            createdAt: true,
          },
        })
      : [];

    return NextResponse.json({
      id: event.id,
      studioName: studio?.name || 'VowLens Studio',
      studioLogoUrl: studio?.logoUrl || null,
      title: event.title,
      slug: event.slug,
      eventType: event.eventType,
      brideName: event.brideName,
      groomName: event.groomName,
      eventDate: event.eventDate,
      location: event.location,
      coverPhoto: event.coverPhoto,
      description: event.description,
      status: event.status,
      allowGuestDownloads: allowMatchDownloads,
      downloadWatermarkedOnly: !allowOriginalDownloads,
      requirePrivacyConsent: event.guestAccess?.requirePrivacyConsent ?? true,
      privacyMode: allowEventWideBrowse ? 'EVENT_GALLERY' : 'SEARCH_ONLY',
      photoCount: event._count.photos,
      photos,
    });
  } catch (err: any) {
    console.error('Fetch event detail error:', err);
    return NextResponse.json({ error: 'Failed to fetch event' }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const admin = await requireAdminFromRequest(req);
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = params;
    const existing = await prisma.event.findFirst({
      where: { id, studioId: admin.studioId },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Event not found in your studio' }, { status: 404 });
    }

    const body = await req.json();

    if (body.status !== undefined && !VALID_STATUSES.has(String(body.status))) {
      return NextResponse.json({ error: 'Invalid event status value.' }, { status: 400 });
    }

    let parsedDate: Date | undefined;
    if (body.eventDate) {
      const d = new Date(body.eventDate);
      if (isNaN(d.getTime())) {
        return NextResponse.json({ error: 'Invalid eventDate format.' }, { status: 400 });
      }
      parsedDate = d;
    }

    let parsedExpires: Date | null | undefined;
    if (body.expiresAt !== undefined) {
      if (!body.expiresAt) parsedExpires = null;
      else {
        const d = new Date(body.expiresAt);
        if (isNaN(d.getTime())) {
          return NextResponse.json({ error: 'Invalid expiresAt format.' }, { status: 400 });
        }
        parsedExpires = d;
      }
    }

    const safeCover =
      body.coverPhoto !== undefined
        ? typeof body.coverPhoto === 'string' && /^https?:\/\//i.test(body.coverPhoto.trim())
          ? body.coverPhoto.trim()
          : null
        : undefined;

    const updated = await prisma.event.update({
      where: { id: existing.id },
      data: {
        title: typeof body.title === 'string' && body.title.trim() ? body.title.trim() : undefined,
        eventType: typeof body.eventType === 'string' ? body.eventType.toUpperCase() : undefined,
        brideName: body.brideName !== undefined ? (body.brideName || null) : undefined,
        groomName: body.groomName !== undefined ? (body.groomName || null) : undefined,
        eventDate: parsedDate,
        location: body.location !== undefined ? (body.location || null) : undefined,
        coverPhoto: safeCover,
        description: body.description !== undefined ? (body.description || null) : undefined,
        isPublic: body.isPublic !== undefined ? !!body.isPublic : undefined,
        status: body.status !== undefined ? String(body.status) : undefined,
        allowGuestDownloads: body.allowGuestDownloads !== undefined ? !!body.allowGuestDownloads : undefined,
        downloadWatermarkedOnly:
          body.downloadWatermarkedOnly !== undefined ? !!body.downloadWatermarkedOnly : undefined,
        guestAccessPaused: body.guestAccessPaused !== undefined ? !!body.guestAccessPaused : undefined,
        expiresAt: parsedExpires,
      },
    });

    if (
      body.privacyMode !== undefined ||
      body.allowEventWideBrowse !== undefined ||
      body.allowGuestDownloads !== undefined ||
      body.downloadWatermarkedOnly !== undefined ||
      body.guestAccessPaused !== undefined ||
      body.expiresAt !== undefined
    ) {
      const allowBrowse =
        body.allowEventWideBrowse !== undefined
          ? !!body.allowEventWideBrowse
          : body.privacyMode === 'EVENT_GALLERY';
      await prisma.guestAccessConfiguration.upsert({
        where: { eventId: existing.id },
        update: {
          privacyMode: allowBrowse ? 'EVENT_GALLERY' : 'SEARCH_ONLY',
          allowEventWideBrowse: allowBrowse,
          allowMatchDownloads: updated.allowGuestDownloads,
          allowOriginalDownloads: updated.allowGuestDownloads && !updated.downloadWatermarkedOnly,
          accessPaused: updated.guestAccessPaused,
          expiresAt: updated.expiresAt,
        },
        create: {
          eventId: existing.id,
          studioId: admin.studioId,
          privacyMode: allowBrowse ? 'EVENT_GALLERY' : 'SEARCH_ONLY',
          allowEventWideBrowse: allowBrowse,
          allowMatchDownloads: updated.allowGuestDownloads,
          allowOriginalDownloads: updated.allowGuestDownloads && !updated.downloadWatermarkedOnly,
          accessPaused: updated.guestAccessPaused,
          expiresAt: updated.expiresAt,
        },
      });
    }

    await writeAuditLog({
      studioId: admin.studioId,
      actorEmail: admin.email,
      action: 'EVENT_UPDATED',
      entityType: 'Event',
      entityId: existing.id,
    });

    return NextResponse.json({
      ...updated,
      usedStorageBytes: Number(updated.usedStorageBytes),
    });
  } catch (err: any) {
    console.error('Update event error:', err);
    return NextResponse.json({ error: 'Failed to update event' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const admin = await requireAdminFromRequest(req);
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = params;
    const confirmDeleteDriveFiles = req.nextUrl.searchParams.get('deleteDrive') === 'true';

    const event = await prisma.event.findFirst({
      where: { id, studioId: admin.studioId },
      include: { photos: true },
    });

    if (!event) {
      return NextResponse.json({ error: 'Event not found in your studio' }, { status: 404 });
    }

    // By default, preserve Google Drive photographs unless explicitly confirmed
    for (const photo of event.photos) {
      if (confirmDeleteDriveFiles) {
        await StorageService.deleteFile(photo.originalUrl, admin.studioId);
        await StorageService.deleteFile(photo.previewUrl, admin.studioId);
        await StorageService.deleteFile(photo.thumbnailUrl, admin.studioId);
      } else {
        if (!photo.originalUrl.includes('/api/photos/gdrive/')) {
          await StorageService.deleteFile(photo.originalUrl, admin.studioId);
        }
        if (!photo.previewUrl.includes('/api/photos/gdrive/')) {
          await StorageService.deleteFile(photo.previewUrl, admin.studioId);
        }
        if (!photo.thumbnailUrl.includes('/api/photos/gdrive/')) {
          await StorageService.deleteFile(photo.thumbnailUrl, admin.studioId);
        }
      }
    }

    await prisma.event.delete({ where: { id: event.id } });

    await writeAuditLog({
      studioId: admin.studioId,
      actorEmail: admin.email,
      action: 'EVENT_DELETED',
      entityType: 'Event',
      entityId: event.id,
      details: `Drive files deleted: ${confirmDeleteDriveFiles}`,
    });

    return NextResponse.json({
      success: true,
      driveFilesDeleted: confirmDeleteDriveFiles,
    });
  } catch (err: any) {
    console.error('Delete event error:', err);
    return NextResponse.json({ error: 'Failed to delete event' }, { status: 500 });
  }
}
