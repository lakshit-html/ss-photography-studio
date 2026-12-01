import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdminFromRequest, writeAuditLog } from '@/lib/auth';
import { QRCodeService } from '@/lib/qr';
import { getActiveGuestBaseUrl } from '@/lib/tunnel';

export const dynamic = 'force-dynamic';

const VALID_EVENT_TYPES = new Set([
  'WEDDING',
  'RECEPTION',
  'ENGAGEMENT',
  'MEHENDI',
  'HALDI',
  'SANGEET',
  'BIRTHDAY',
  'CORPORATE',
  'OTHER',
]);

export async function GET(req: NextRequest) {
  try {
    const admin = await requireAdminFromRequest(req);
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [events, faceCounts] = await Promise.all([
      prisma.event.findMany({
        where: { studioId: admin.studioId },
        orderBy: { eventDate: 'desc' },
        select: {
          id: true,
          studioId: true,
          title: true,
          slug: true,
          eventType: true,
          brideName: true,
          groomName: true,
          eventDate: true,
          location: true,
          coverPhoto: true,
          description: true,
          isPublic: true,
          status: true,
          allowGuestDownloads: true,
          downloadWatermarkedOnly: true,
          guestAccessPaused: true,
          expiresAt: true,
          driveFolderId: true,
          maxStorageMB: true,
          usedStorageBytes: true,
          qrCodeDataUrl: true,
          createdAt: true,
          updatedAt: true,
          guestAccess: true,
          _count: { select: { photos: true } },
        },
      }),
      prisma.faceEmbedding.groupBy({
        by: ['eventId'],
        where: { studioId: admin.studioId },
        _count: { id: true },
      }),
    ]);

    const faceMap = new Map(faceCounts.map((f) => [f.eventId, f._count.id]));
    const appUrl = getActiveGuestBaseUrl(req);

    const formatted = await Promise.all(
      events.map(async (e) => {
        let qr = e.qrCodeDataUrl;
        if (!qr || qr.includes('trycloudflare.com')) {
          try {
            qr = await QRCodeService.generateDataUrl(`${appUrl}/event/${e.slug}`, { width: 400 });
          } catch {
            // keep existing qr
          }
        }
        return {
          ...e,
          usedStorageBytes: Number(e.usedStorageBytes),
          photoCount: e._count.photos,
          faceCount: faceMap.get(e.id) || 0,
          qrCodeDataUrl: qr,
          guestUrl: `${appUrl}/event/${e.slug}`,
        };
      })
    );

    return NextResponse.json(formatted);
  } catch (err: any) {
    console.error('Fetch events error:', err);
    return NextResponse.json({ error: 'Failed to fetch events' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminFromRequest(req);
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const eventDate = body?.eventDate;

    if (!title || !eventDate) {
      return NextResponse.json({ error: 'Title and event date are required' }, { status: 400 });
    }

    const eventTypeRaw = typeof body.eventType === 'string' ? body.eventType.toUpperCase() : 'WEDDING';
    const eventType = VALID_EVENT_TYPES.has(eventTypeRaw) ? eventTypeRaw : 'OTHER';

    const coverPhoto =
      typeof body.coverPhoto === 'string' && /^https?:\/\//i.test(body.coverPhoto.trim())
        ? body.coverPhoto.trim()
        : null;

    const baseSlug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || `event-${Date.now()}`;

    let slug = baseSlug;
    let counter = 1;
    while (await prisma.event.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${counter++}`;
    }

    const appUrl = getActiveGuestBaseUrl(req);
    const eventUrl = `${appUrl}/event/${slug}`;
    const qrCodeDataUrl = await QRCodeService.generateDataUrl(eventUrl, { width: 400 });

    const parsedDate = new Date(eventDate);
    const validDate = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    const parsedExpires = body.expiresAt ? new Date(body.expiresAt) : null;
    const expiresAt = parsedExpires && !isNaN(parsedExpires.getTime()) ? parsedExpires : null;

    const allowGuestDownloads = body.allowGuestDownloads !== false;
    const downloadWatermarkedOnly = body.downloadWatermarkedOnly === true;
    const allowEventWideBrowse = body.allowEventWideBrowse === true;
    const privacyMode = allowEventWideBrowse ? 'EVENT_GALLERY' : 'SEARCH_ONLY';

    const newEvent = await prisma.event.create({
      data: {
        studioId: admin.studioId,
        title,
        slug,
        eventType,
        brideName: typeof body.brideName === 'string' ? body.brideName.trim() || null : null,
        groomName: typeof body.groomName === 'string' ? body.groomName.trim() || null : null,
        eventDate: validDate,
        location: typeof body.location === 'string' ? body.location.trim() || null : null,
        coverPhoto,
        description: typeof body.description === 'string' ? body.description.trim() || null : null,
        isPublic: body.isPublic !== false,
        status: 'ACTIVE',
        allowGuestDownloads,
        downloadWatermarkedOnly,
        expiresAt,
        maxStorageMB: Math.max(100, Number(body.maxStorageMB || 10000)),
        qrCodeDataUrl,
      },
    });

    await prisma.guestAccessConfiguration.create({
      data: {
        eventId: newEvent.id,
        studioId: admin.studioId,
        privacyMode,
        allowMatchDownloads: allowGuestDownloads,
        allowOriginalDownloads: allowGuestDownloads && !downloadWatermarkedOnly,
        allowEventWideBrowse,
        requirePrivacyConsent: body.requirePrivacyConsent !== false,
        maxSearchesPerHour: Math.min(200, Math.max(5, Number(body.maxSearchesPerHour || 30))),
        expiresAt,
      },
    });

    await writeAuditLog({
      studioId: admin.studioId,
      actorEmail: admin.email,
      action: 'EVENT_CREATED',
      entityType: 'Event',
      entityId: newEvent.id,
      details: `${title} (${eventType})`,
    });

    return NextResponse.json(
      {
        ...newEvent,
        usedStorageBytes: Number(newEvent.usedStorageBytes),
        guestUrl: eventUrl,
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error('Create event error:', err);
    return NextResponse.json({ error: 'Failed to create event' }, { status: 500 });
  }
}
