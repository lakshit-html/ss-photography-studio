import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import prisma from '@/lib/prisma';
import { requireAdminFromRequest, writeAuditLog } from '@/lib/auth';
import { verifySignedLicenseKey } from '@/lib/license';
import { FaceRecognitionService } from '@/lib/face-recognition';
import { StorageService } from '@/lib/storage';
import { QRCodeService } from '@/lib/qr';
import { getActiveGuestBaseUrl } from '@/lib/tunnel';
import { processAndIngestPhoto } from '@/lib/processing-engine';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = await requireAdminFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const [studio, settings, license, drive, eventsCount] = await Promise.all([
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
        onboardingCompleted: true,
        onboardingStep: true,
      },
    }),
    prisma.studioSettings.findUnique({ where: { studioId: session.studioId } }),
    prisma.license.findFirst({ where: { studioId: session.studioId }, orderBy: { activatedAt: 'desc' } }),
    prisma.googleDriveConnection.findUnique({
      where: { studioId: session.studioId },
      select: { status: true, accountEmail: true, accountName: true, rootFolderId: true },
    }),
    prisma.event.count({ where: { studioId: session.studioId } }),
  ]);

  return NextResponse.json({ studio, settings, license, drive, eventsCount });
}

export async function POST(req: NextRequest) {
  const session = await requireAdminFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await req.json();
    const action = body?.action as string;

    if (action === 'SAVE_PROFILE') {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!name) return NextResponse.json({ error: 'Studio name is required.' }, { status: 400 });

      const updated = await prisma.studio.update({
        where: { id: session.studioId },
        data: {
          name,
          ownerName: typeof body.ownerName === 'string' ? body.ownerName.trim() || null : undefined,
          email: typeof body.email === 'string' && body.email.trim() ? body.email.trim().toLowerCase() : undefined,
          phone: typeof body.phone === 'string' ? body.phone.trim() || null : undefined,
          location: typeof body.location === 'string' ? body.location.trim() || null : undefined,
          onboardingStep: Math.max(3, Number(body.onboardingStep || 3)),
        },
      });
      await prisma.watermarkSettings.updateMany({
        where: { studioId: session.studioId },
        data: { studioName: name },
      });
      return NextResponse.json({ success: true, studio: updated });
    }

    if (action === 'SAVE_CAMERA_SETTINGS') {
      const watchDir = typeof body.cameraWatchDir === 'string' ? body.cameraWatchDir.trim() : '';
      const updated = await prisma.studioSettings.upsert({
        where: { studioId: session.studioId },
        update: {
          ...(watchDir ? { cameraWatchDir: watchDir } : {}),
          cameraAutoStart: !!body.cameraAutoStart,
          fileStabilityMs: Math.min(10000, Math.max(500, Number(body.fileStabilityMs || 1500))),
        },
        create: {
          studioId: session.studioId,
          cameraWatchDir: watchDir || path.resolve(process.cwd(), 'tether_inbox'),
          cameraAutoStart: !!body.cameraAutoStart,
        },
      });
      await prisma.studio.update({
        where: { id: session.studioId },
        data: { onboardingStep: 6 },
      });
      return NextResponse.json({ success: true, settings: updated });
    }

    if (action === 'VERIFY_AI_ENGINE') {
      const health = await FaceRecognitionService.getEngineHealth();
      if (health.ready) {
        await prisma.studio.update({
          where: { id: session.studioId },
          data: { onboardingStep: 7 },
        });
      }
      return NextResponse.json({ success: health.ready, health });
    }

    if (action === 'CREATE_DEMO_EVENT') {
      const studio = await prisma.studio.findUnique({ where: { id: session.studioId } });
      const slugBase = `${studio?.slug || 'studio'}-demo-gallery`;
      let slug = slugBase;
      let idx = 1;
      while (await prisma.event.findUnique({ where: { slug } })) {
        slug = `${slugBase}-${idx++}`;
      }

      const appUrl = getActiveGuestBaseUrl(req);
      const qrCodeDataUrl = await QRCodeService.generateDataUrl(`${appUrl}/event/${slug}`, { width: 400 });

      const demoEvent = await prisma.event.create({
        data: {
          studioId: session.studioId,
          title: 'VowLens Demo Celebration',
          slug,
          eventType: 'WEDDING',
          brideName: 'Demo Bride',
          groomName: 'Demo Groom',
          eventDate: new Date(),
          location: studio?.location || 'Studio Preview',
          description: 'Interactive onboarding test event verifying local AI indexing, QR code generation, and guest selfie search.',
          isPublic: true,
          status: 'ACTIVE',
          allowGuestDownloads: true,
          downloadWatermarkedOnly: false,
          qrCodeDataUrl,
        },
      });

      await prisma.guestAccessConfiguration.create({
        data: {
          eventId: demoEvent.id,
          studioId: session.studioId,
          privacyMode: 'SEARCH_ONLY',
          allowMatchDownloads: true,
          allowOriginalDownloads: true,
        },
      });

      // Optionally ingest bundled test fixture if present on disk
      let demoPhoto: any = null;
      const fixturePath = path.resolve(process.cwd(), 'tests', 'fixtures', 'person1_a.jpg');
      if (fs.existsSync(fixturePath)) {
        const buf = fs.readFileSync(fixturePath);
        demoPhoto = await processAndIngestPhoto({
          studioId: session.studioId,
          eventId: demoEvent.id,
          filename: 'demo_portrait.jpg',
          buffer: buf,
          source: 'MANUAL',
          sourceDevice: 'Onboarding Demo',
        });
      }

      await prisma.studio.update({
        where: { id: session.studioId },
        data: { onboardingStep: 8 },
      });

      await writeAuditLog({
        studioId: session.studioId,
        actorEmail: session.email,
        action: 'ONBOARDING_DEMO_EVENT',
        entityType: 'Event',
        entityId: demoEvent.id,
      });

      return NextResponse.json({
        success: true,
        event: { ...demoEvent, usedStorageBytes: Number(demoEvent.usedStorageBytes) },
        demoPhoto,
      });
    }

    if (action === 'COMPLETE') {
      const studio = await prisma.studio.update({
        where: { id: session.studioId },
        data: { onboardingCompleted: true, onboardingStep: 8 },
      });
      await writeAuditLog({
        studioId: session.studioId,
        actorEmail: session.email,
        action: 'ONBOARDING_COMPLETED',
        entityType: 'Studio',
        entityId: session.studioId,
      });
      return NextResponse.json({ success: true, studio });
    }

    if (action === 'SET_STEP') {
      const step = Math.min(8, Math.max(1, Number(body.step || 1)));
      const studio = await prisma.studio.update({
        where: { id: session.studioId },
        data: { onboardingStep: step },
      });
      return NextResponse.json({ success: true, studio });
    }

    return NextResponse.json({ error: 'Unknown onboarding action.' }, { status: 400 });
  } catch (err: any) {
    console.error('Onboarding error:', err);
    return NextResponse.json({ error: err.message || 'Onboarding step failed.' }, { status: 500 });
  }
}
