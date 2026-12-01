import crypto from 'crypto';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import {
  COOKIE_NAME,
  hashPassword,
  signAdminToken,
  writeAuditLog,
} from '@/lib/auth';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { hashApiKey } from '@/lib/runtime-secrets';
import { getWritableDataDir } from '@/lib/paths';
import { writeDiagnosticLog } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`register:${ip}`, 8, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many registration requests. Try again in ${limit.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const studioName = typeof body?.studioName === 'string' ? body.studioName.trim() : '';
    const ownerName = typeof body?.ownerName === 'string' ? body.ownerName.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';
    const location = typeof body?.location === 'string' ? body.location.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!studioName || !email || password.length < 8) {
      return NextResponse.json(
        { error: 'Studio name, valid email, and password (at least 8 characters) are required.' },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Please provide a valid email address.' }, { status: 400 });
    }

    const existingUser = await prisma.adminUser.findUnique({ where: { email } });
    if (existingUser) {
      return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
    }

    const baseSlug =
      studioName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'studio';
    let slug = baseSlug;
    let counter = 1;
    while (await prisma.studio.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${counter++}`;
    }

    const rawIngestKey = `vl_studio_${crypto.randomBytes(20).toString('hex')}`;
    const ingestApiKeyHash = hashApiKey(rawIngestKey);
    const passwordHash = await hashPassword(password);

    const studio = await prisma.studio.create({
      data: {
        name: studioName,
        slug,
        ownerName: ownerName || studioName,
        email,
        phone: phone || null,
        location: location || null,
        ingestApiKeyHash,
        onboardingCompleted: false,
        onboardingStep: 2,
      },
    });

    const user = await prisma.adminUser.create({
      data: {
        id: `user_${crypto.randomBytes(8).toString('hex')}`,
        studioId: studio.id,
        email,
        passwordHash,
        name: ownerName || studioName,
        role: 'OWNER',
      },
    });

    await Promise.all([
      prisma.storageConfiguration.create({
        data: {
          studioId: studio.id,
          provider: 'gdrive',
          folderTemplate: 'VowLens/{studio}/Events/{event}',
          preserveExif: true,
        },
      }),
      prisma.studioSettings.create({
        data: {
          studioId: studio.id,
          cameraWatchDir: path.join(getWritableDataDir(), 'tether_inbox', studio.slug),
          faceMatchThreshold: 0.42,
          maxConcurrentJobs: 1,
          backupDir: path.join(getWritableDataDir(), 'backups'),
        },
      }),
      prisma.googleDriveConnection.create({
        data: {
          studioId: studio.id,
          status: 'DISCONNECTED',
        },
      }),
      prisma.watermarkSettings.create({
        data: {
          id: `wm_${studio.id}`,
          studioId: studio.id,
          studioName,
          opacity: 0.7,
          sizePercentage: 15,
          position: 'BOTTOM_RIGHT',
        },
      }),
    ]);

    const payload = {
      userId: user.id,
      studioId: studio.id,
      email: user.email,
      role: 'OWNER' as const,
      name: user.name,
    };
    const token = await signAdminToken(payload);
    const isHttps =
      req.nextUrl.protocol === 'https:' ||
      req.headers.get('x-forwarded-proto') === 'https';

    await writeAuditLog({
      studioId: studio.id,
      actorEmail: email,
      action: 'STUDIO_REGISTERED',
      entityType: 'Studio',
      entityId: studio.id,
      ipAddress: ip,
    });
    writeDiagnosticLog('INFO', 'STUDIO', `Registered new studio "${studioName}" (${studio.id})`, studio.id);

    const response = NextResponse.json(
      {
        success: true,
        studio: { id: studio.id, name: studio.name, slug: studio.slug },
        user: payload,
        ingestApiKey: rawIngestKey,
      },
      { status: 201 }
    );

    response.cookies.set({
      name: COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24,
    });

    return response;
  } catch (err: any) {
    console.error('Studio registration error:', err);
    return NextResponse.json({ error: 'Failed to register studio.' }, { status: 500 });
  }
}
