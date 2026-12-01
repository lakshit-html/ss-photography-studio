import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import prisma from '@/lib/prisma';
import { requireAdminFromRequest, writeAuditLog } from '@/lib/auth';
import { StorageService } from '@/lib/storage';
import { hashApiKey } from '@/lib/runtime-secrets';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = await requireAdminFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const studio = await prisma.studio.findUnique({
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
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!studio) return NextResponse.json({ error: 'Studio not found' }, { status: 404 });
  return NextResponse.json({ studio });
}

export async function PUT(req: NextRequest) {
  const session = await requireAdminFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const contentType = req.headers.get('content-type') || '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const logoFile = formData.get('logo') as File | null;
      let logoUrl: string | undefined;

      if (logoFile && logoFile.size > 0) {
        if (logoFile.size > 2 * 1024 * 1024) {
          return NextResponse.json({ error: 'Studio logo must be under 2 MB.' }, { status: 400 });
        }
        const buf = Buffer.from(await logoFile.arrayBuffer());
        const meta = await sharp(buf).metadata();
        if (!meta.format || !['png', 'jpeg', 'webp'].includes(meta.format)) {
          return NextResponse.json({ error: 'Logo must be PNG, JPEG, or WebP.' }, { status: 400 });
        }
        const cleanPng = await sharp(buf).resize({ width: 512, withoutEnlargement: true }).png().toBuffer();
        const saved = await StorageService.saveFile(session.studioId, 'branding', 'studio-logo.png', cleanPng, {
          studioId: session.studioId,
          syncToDrive: false,
        });
        logoUrl = saved.url;
      }

      const name = typeof formData.get('name') === 'string' ? String(formData.get('name')).trim() : undefined;
      const updated = await prisma.studio.update({
        where: { id: session.studioId },
        data: {
          ...(name ? { name } : {}),
          ...(logoUrl ? { logoUrl } : {}),
        },
        select: {
          id: true,
          name: true,
          slug: true,
          ownerName: true,
          email: true,
          phone: true,
          location: true,
          logoUrl: true,
        },
      });
      return NextResponse.json({ success: true, studio: updated });
    }

    const body = await req.json();

    if (body?.action === 'ROTATE_INGEST_KEY') {
      const rawKey = `vl_studio_${crypto.randomBytes(20).toString('hex')}`;
      await prisma.studio.update({
        where: { id: session.studioId },
        data: { ingestApiKeyHash: hashApiKey(rawKey) },
      });
      await writeAuditLog({
        studioId: session.studioId,
        actorEmail: session.email,
        action: 'INGEST_KEY_ROTATED',
      });
      return NextResponse.json({ success: true, ingestApiKey: rawKey });
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) return NextResponse.json({ error: 'Studio name is required.' }, { status: 400 });

    const updated = await prisma.studio.update({
      where: { id: session.studioId },
      data: {
        name,
        ownerName: typeof body.ownerName === 'string' ? body.ownerName.trim() || null : undefined,
        phone: typeof body.phone === 'string' ? body.phone.trim() || null : undefined,
        location: typeof body.location === 'string' ? body.location.trim() || null : undefined,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        ownerName: true,
        email: true,
        phone: true,
        location: true,
        logoUrl: true,
      },
    });

    await writeAuditLog({
      studioId: session.studioId,
      actorEmail: session.email,
      action: 'STUDIO_PROFILE_UPDATED',
      entityType: 'Studio',
      entityId: session.studioId,
    });

    return NextResponse.json({ success: true, studio: updated });
  } catch (err: any) {
    console.error('Studio profile update error:', err);
    return NextResponse.json({ error: 'Failed to update studio profile.' }, { status: 500 });
  }
}
