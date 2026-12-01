import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdminFromRequest } from '@/lib/auth';
import { QRCodeService } from '@/lib/qr';
import { getActiveGuestBaseUrl } from '@/lib/tunnel';
import { sanitizeHeaderFilename } from '@/lib/paths';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const format = req.nextUrl.searchParams.get('format') || 'png';
    const theme = req.nextUrl.searchParams.get('theme') === 'midnight' ? 'midnight' : 'ivory';
    const headline = req.nextUrl.searchParams.get('headline') || undefined;
    const admin = await requireAdminFromRequest(req);

    const event = await prisma.event.findFirst({
      where: { OR: [{ id }, { slug: id }] },
    });

    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const isOwner = !!(admin && admin.studioId === (event.studioId || 'studio_default'));
    if (!isOwner && (!event.isPublic || event.status === 'ARCHIVED' || event.guestAccessPaused)) {
      return NextResponse.json({ error: 'QR code unavailable for private/paused event' }, { status: 403 });
    }

    const studio = await prisma.studio.findUnique({
      where: { id: event.studioId || 'studio_default' },
      select: { name: true },
    });

    const appUrl = getActiveGuestBaseUrl(req);
    const eventUrl = `${appUrl}/event/${event.slug}`;
    const safeSlug = sanitizeHeaderFilename(event.slug);

    if (format === 'poster') {
      const dateStr = new Date(event.eventDate).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
      const posterSvg = await QRCodeService.generatePrintablePosterSvg(
        event.title,
        dateStr,
        event.location || 'Wedding Celebration',
        eventUrl,
        {
          studioName: studio?.name || 'VowLens',
          headline,
          theme,
        }
      );

      return new NextResponse(posterSvg, {
        headers: {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Content-Disposition': `attachment; filename="${safeSlug}-vowlens-qr-poster.svg"`,
        },
      });
    }

    if (format === 'svg') {
      const svg = await QRCodeService.generateSvg(eventUrl, { width: 500 });
      return new NextResponse(svg, {
        headers: {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Content-Disposition': `attachment; filename="${safeSlug}-qr.svg"`,
        },
      });
    }

    const dataUrl = await QRCodeService.generateDataUrl(eventUrl, { width: 600 });
    const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');
    const imgBuffer = Buffer.from(base64Data, 'base64');

    return new NextResponse(imgBuffer, {
      headers: {
        'Content-Type': 'image/png',
        'Content-Disposition': `attachment; filename="${safeSlug}-qr.png"`,
      },
    });
  } catch (err: any) {
    console.error('QR download error:', err);
    return NextResponse.json({ error: 'Failed to generate QR' }, { status: 500 });
  }
}
