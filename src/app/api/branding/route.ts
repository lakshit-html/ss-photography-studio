import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import prisma from '@/lib/prisma';
import { requireAdminFromRequest } from '@/lib/auth';
import { StorageService } from '@/lib/storage';

export const dynamic = 'force-dynamic';

const VALID_POSITIONS = new Set(['BOTTOM_RIGHT', 'BOTTOM_LEFT', 'TOP_RIGHT', 'TOP_LEFT', 'CENTER']);

export async function GET(req: NextRequest) {
  try {
    const admin = await requireAdminFromRequest(req);
    if (!admin) {
      // Minimal safe health response for load balancers
      return NextResponse.json({
        product: 'VowLens',
        status: 'ok',
      });
    }

    const settings = await prisma.watermarkSettings.findFirst({
      where: { studioId: admin.studioId },
    });
    return NextResponse.json(settings || {});
  } catch (err: any) {
    console.error('Fetch branding error:', err);
    return NextResponse.json({ error: 'Failed to fetch settings' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const admin = await requireAdminFromRequest(req);
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const contentType = req.headers.get('content-type') || '';

    let logoUrl: string | undefined = undefined;
    let studioName: string | undefined = undefined;
    let opacity = 0.7;
    let sizePercentage = 15;
    let position = 'BOTTOM_RIGHT';
    let applyToAll = true;
    let allowOriginalDownload = true;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('logo') as File | null;
      if (file && file.size > 0) {
        if (file.size > 2 * 1024 * 1024) {
          return NextResponse.json({ error: 'Logo file must be under 2 MB.' }, { status: 400 });
        }
        const buffer = Buffer.from(await file.arrayBuffer());
        const meta = await sharp(buffer).metadata();
        if (!meta.format || !['png', 'jpeg', 'webp'].includes(meta.format)) {
          return NextResponse.json({ error: 'Logo must be a valid PNG, JPEG, or WebP image.' }, { status: 400 });
        }
        const sanitizedLogo = await sharp(buffer).resize({ width: 512, withoutEnlargement: true }).png().toBuffer();
        const saved = await StorageService.saveFile(admin.studioId, 'branding', 'watermark-logo.png', sanitizedLogo, {
          studioId: admin.studioId,
          syncToDrive: false,
        });
        logoUrl = saved.url;
      }
      if (formData.get('studioName')) studioName = String(formData.get('studioName')).trim();
      if (formData.get('opacity')) opacity = parseFloat(String(formData.get('opacity')));
      if (formData.get('sizePercentage')) sizePercentage = parseInt(String(formData.get('sizePercentage')), 10);
      if (formData.get('position')) position = String(formData.get('position'));
      if (formData.get('applyToAll')) applyToAll = formData.get('applyToAll') === 'true';
      if (formData.get('allowOriginalDownload')) allowOriginalDownload = formData.get('allowOriginalDownload') === 'true';
    } else {
      const body = await req.json();
      studioName = typeof body.studioName === 'string' ? body.studioName.trim() : undefined;
      opacity = Number(body.opacity ?? opacity);
      sizePercentage = Number(body.sizePercentage ?? sizePercentage);
      position = String(body.position ?? position);
      applyToAll = body.applyToAll ?? applyToAll;
      allowOriginalDownload = body.allowOriginalDownload ?? allowOriginalDownload;
      if (typeof body.logoUrl === 'string' && (body.logoUrl.startsWith('/uploads/') || /^https:\/\//i.test(body.logoUrl))) {
        logoUrl = body.logoUrl;
      }
    }

    opacity = Math.min(1.0, Math.max(0.1, Number.isFinite(opacity) ? opacity : 0.7));
    sizePercentage = Math.min(30, Math.max(5, Number.isFinite(sizePercentage) ? Math.round(sizePercentage) : 15));
    if (!VALID_POSITIONS.has(position)) position = 'BOTTOM_RIGHT';

    const existing = await prisma.watermarkSettings.findFirst({
      where: { studioId: admin.studioId },
    });

    const updated = existing
      ? await prisma.watermarkSettings.update({
          where: { id: existing.id },
          data: {
            ...(logoUrl !== undefined ? { logoUrl } : {}),
            ...(studioName ? { studioName } : {}),
            opacity,
            sizePercentage,
            position,
            applyToAll,
            allowOriginalDownload,
          },
        })
      : await prisma.watermarkSettings.create({
          data: {
            id: `wm_${admin.studioId}`,
            studioId: admin.studioId,
            studioName: studioName || admin.name || 'VowLens Studio',
            logoUrl,
            opacity,
            sizePercentage,
            position,
            applyToAll,
            allowOriginalDownload,
          },
        });

    return NextResponse.json(updated);
  } catch (err: any) {
    console.error('Update branding error:', err);
    return NextResponse.json({ error: 'Failed to update branding settings' }, { status: 500 });
  }
}
