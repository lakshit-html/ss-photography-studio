import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import {
  GUEST_COOKIE_NAME,
  requireAdminFromRequest,
  signGuestSessionToken,
} from '@/lib/auth';
import { FaceRecognitionService } from '@/lib/face-recognition';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const MAX_SELFIE_BYTES = 5 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);

  try {
    const formData = await req.formData();
    const eventIdOrSlug = formData.get('eventId') as string | null;
    const selfieFile = formData.get('selfie') as File | null;
    const selfieBase64 = formData.get('selfieBase64') as string | null;
    const consentAccepted = formData.get('consentAccepted') !== 'false';
    const customThreshold = formData.get('threshold') as string | null;

    if (!eventIdOrSlug) {
      return NextResponse.json({ error: 'Event identifier is required' }, { status: 400 });
    }

    if (!consentAccepted) {
      return NextResponse.json(
        { error: 'Please accept the biometric privacy notice before searching.' },
        { status: 400 }
      );
    }

    if (!selfieFile && !selfieBase64) {
      return NextResponse.json({ error: 'Selfie photo is required for face discovery' }, { status: 400 });
    }

    const event = await prisma.event.findFirst({
      where: {
        OR: [{ id: eventIdOrSlug }, { slug: eventIdOrSlug }],
      },
      include: { guestAccess: true },
    });

    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const admin = await requireAdminFromRequest(req);
    const isOwnerAdmin = !!(admin && admin.studioId === (event.studioId || 'studio_default'));

    if (!isOwnerAdmin) {
      if (!event.isPublic || event.status === 'ARCHIVED') {
        return NextResponse.json({ error: 'This gallery is private or archived.' }, { status: 403 });
      }
      if (event.guestAccessPaused || event.guestAccess?.accessPaused) {
        return NextResponse.json({ error: 'Guest search is currently paused by the studio.' }, { status: 403 });
      }
      const exp = event.guestAccess?.expiresAt || event.expiresAt;
      if (exp && exp.getTime() < Date.now()) {
        return NextResponse.json({ error: 'This event gallery has expired.' }, { status: 410 });
      }

      const maxPerHour = event.guestAccess?.maxSearchesPerHour || 30;
      const rl = checkRateLimit(`face-match:${event.id}:${ip}`, maxPerHour, 60 * 60 * 1000);
      if (!rl.allowed) {
        return NextResponse.json(
          { error: `Search rate limit reached. Try again in ${rl.retryAfterSec}s.` },
          { status: 429 }
        );
      }
    }

    let selfieBuffer: Buffer;
    if (selfieFile) {
      if (selfieFile.size > MAX_SELFIE_BYTES) {
        return NextResponse.json({ error: 'Selfie image must be under 5 MB.' }, { status: 413 });
      }
      selfieBuffer = Buffer.from(await selfieFile.arrayBuffer());
    } else if (selfieBase64) {
      const cleanBase64 = selfieBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
      if (cleanBase64.length > MAX_SELFIE_BYTES * 1.4) {
        return NextResponse.json({ error: 'Selfie image exceeds 5 MB limit.' }, { status: 413 });
      }
      selfieBuffer = Buffer.from(cleanBase64, 'base64');
    } else {
      return NextResponse.json({ error: 'Invalid selfie input' }, { status: 400 });
    }

    if (selfieBuffer.length === 0 || selfieBuffer.length > MAX_SELFIE_BYTES) {
      return NextResponse.json({ error: 'Invalid selfie image size.' }, { status: 400 });
    }

    // 1. In-memory only face detection (never written to disk or logged)
    const detectedFaces = await FaceRecognitionService.detectFaces(selfieBuffer);
    if (detectedFaces.length === 0) {
      return NextResponse.json(
        {
          error:
            'No clear face detected in your selfie. Please look straight toward the camera in good lighting and try again.',
          matches: [],
          foundCount: 0,
        },
        { status: 422 }
      );
    }

    const selfieEmbedding = detectedFaces[0].embedding;
    const studioId = event.studioId || 'studio_default';

    // 2. Strictly scoped to (event.id, studioId)
    const [eventFaces, studioSettings] = await Promise.all([
      prisma.faceEmbedding.findMany({
        where: { eventId: event.id, studioId },
        select: { photoId: true, embedding: true },
      }),
      prisma.studioSettings.findUnique({
        where: { studioId },
        select: { faceMatchThreshold: true },
      }),
    ]);

    if (eventFaces.length === 0) {
      return NextResponse.json({
        message: 'No indexed faces are available in this event yet. Check back shortly as photos are processed.',
        matches: [],
        foundCount: 0,
      });
    }

    // 3. Server-locked threshold (never trust untrusted guest threshold override)
    let threshold = studioSettings?.faceMatchThreshold ?? FaceRecognitionService.DEFAULT_MATCH_THRESHOLD;
    if (isOwnerAdmin && customThreshold) {
      const parsed = parseFloat(customThreshold);
      if (Number.isFinite(parsed)) {
        threshold = Math.min(0.75, Math.max(0.36, parsed));
      }
    }

    const parsedFaces = eventFaces.map((f) => ({
      photoId: f.photoId,
      embedding: JSON.parse(f.embedding) as number[],
    }));

    const matchResults = FaceRecognitionService.matchGuestSelfie(
      selfieEmbedding,
      parsedFaces,
      threshold
    );

    if (matchResults.length === 0) {
      return NextResponse.json({
        message: 'No matching photos found yet. Please try another well-lit selfie or check back soon.',
        matches: [],
        foundCount: 0,
      });
    }

    const matchedPhotoIds = matchResults.map((m) => m.photoId);
    const scoreMap = new Map(matchResults.map((m) => [m.photoId, m.score]));

    const allowMatchDownloads =
      event.guestAccess?.allowMatchDownloads ?? event.allowGuestDownloads;
    const allowOriginalDownloads =
      allowMatchDownloads &&
      !event.downloadWatermarkedOnly &&
      (event.guestAccess?.allowOriginalDownloads ?? true);

    const photos = await prisma.photo.findMany({
      where: {
        id: { in: matchedPhotoIds },
        eventId: event.id,
        studioId,
      },
      select: {
        id: true,
        filename: true,
        previewUrl: true,
        thumbnailUrl: true,
        originalUrl: allowOriginalDownloads || isOwnerAdmin,
        fileSize: true,
        width: true,
        height: true,
        createdAt: true,
      },
    });

    const formattedMatches = photos
      .map((p) => ({
        ...p,
        similarityScore: scoreMap.get(p.id) || 0,
      }))
      .sort((a, b) => b.similarityScore - a.similarityScore);

    const guestToken = await signGuestSessionToken({
      eventId: event.id,
      studioId,
      photoIds: formattedMatches.map((m) => m.id),
      consentAccepted: true,
    });

    const res = NextResponse.json({
      success: true,
      foundCount: formattedMatches.length,
      matches: formattedMatches,
      allowGuestDownloads: allowMatchDownloads,
      allowOriginalDownload: allowOriginalDownloads,
      eventTitle: event.title,
    });

    res.cookies.set({
      name: GUEST_COOKIE_NAME,
      value: guestToken,
      httpOnly: true,
      secure: req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 6,
    });

    return res;
  } catch (err: any) {
    console.error('Face match error:', err);
    return NextResponse.json(
      { error: 'An error occurred while matching your selfie against this event.' },
      { status: 500 }
    );
  }
}
