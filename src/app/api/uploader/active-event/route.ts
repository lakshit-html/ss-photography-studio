import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import prisma from '@/lib/prisma';
import { requireStudioOrIngestAuth } from '@/lib/auth';
import { getUploaderDataDir } from '@/lib/paths';

export const dynamic = 'force-dynamic';

function getConfigPath() {
  return path.join(getUploaderDataDir(), 'active-event.json');
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireStudioOrIngestAuth(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const settings = await prisma.studioSettings.findUnique({
      where: { studioId: auth.studioId },
      select: { defaultEventId: true },
    });

    if (settings?.defaultEventId) {
      const matched = await prisma.event.findFirst({
        where: { id: settings.defaultEventId, studioId: auth.studioId },
      });
      if (matched) {
        return NextResponse.json({
          eventId: matched.id,
          activeEventId: matched.id,
          eventTitle: matched.title,
          slug: matched.slug,
        });
      }
    }

    const configPath = getConfigPath();
    if (fs.existsSync(configPath)) {
      const data = JSON.parse(await fs.promises.readFile(configPath, 'utf8'));
      const candidateId = data.eventId || data.activeEventId || '';
      if (candidateId) {
        const matched = await prisma.event.findFirst({
          where: {
            studioId: auth.studioId,
            OR: [{ id: candidateId }, { slug: candidateId }],
          },
        });
        if (matched) {
          return NextResponse.json({
            eventId: matched.id,
            activeEventId: matched.id,
            eventTitle: matched.title,
            slug: matched.slug,
          });
        }
      }
    }

    const latest = await prisma.event.findFirst({
      where: { studioId: auth.studioId, status: 'ACTIVE' },
      orderBy: { eventDate: 'desc' },
    });

    return NextResponse.json({
      eventId: latest?.id || '',
      activeEventId: latest?.id || '',
      eventTitle: latest?.title || 'No Active Event',
      slug: latest?.slug || '',
    });
  } catch (err: any) {
    return NextResponse.json({ error: 'Failed to resolve active event' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioOrIngestAuth(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { eventId } = await req.json();
    if (!eventId) {
      return NextResponse.json({ error: 'eventId is required' }, { status: 400 });
    }

    const event = await prisma.event.findFirst({
      where: { id: eventId, studioId: auth.studioId },
    });

    if (!event) {
      return NextResponse.json({ error: 'Event not found in your studio' }, { status: 404 });
    }

    await prisma.studioSettings.upsert({
      where: { studioId: auth.studioId },
      update: { defaultEventId: event.id },
      create: { studioId: auth.studioId, defaultEventId: event.id },
    });

    const payload = {
      studioId: auth.studioId,
      eventId: event.id,
      eventTitle: event.title,
      slug: event.slug,
      updatedAt: new Date().toISOString(),
    };

    const configPath = getConfigPath();
    fs.mkdirSync(path.dirname(configPath), { recursive: true });
    await fs.promises.writeFile(configPath, JSON.stringify(payload, null, 2), 'utf8');

    return NextResponse.json({ success: true, activeEvent: payload });
  } catch (err: any) {
    return NextResponse.json({ error: 'Failed to update active event' }, { status: 500 });
  }
}
