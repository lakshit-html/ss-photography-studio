import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdminFromRequest, writeAuditLog } from '@/lib/auth';
import { verifySignedLicenseKey } from '@/lib/license';
import { writeDiagnosticLog } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = await requireAdminFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const record = await prisma.license.findFirst({
    where: { studioId: session.studioId },
    orderBy: { activatedAt: 'desc' },
  });

  if (!record) {
    return NextResponse.json({
      activated: false,
      status: 'UNACTIVATED',
      licenseType: null,
      daysRemaining: null,
    });
  }

  if (record.licenseKey.startsWith('VL1.')) {
    const verified = verifySignedLicenseKey(record.licenseKey);
    return NextResponse.json({
      activated: verified.valid,
      status: verified.status,
      reason: verified.reason,
      licenseType: verified.payload?.licenseType || record.licenseType,
      licenseId: verified.payload?.licenseId || record.id,
      studioName: verified.payload?.studioName,
      issuedToEmail: verified.payload?.email || record.issuedToEmail,
      expiresAt: verified.payload?.expiresAt || record.expiresAt,
      daysRemaining: verified.daysRemaining ?? null,
      activatedAt: record.activatedAt,
    });
  }

  const now = Date.now();
  const exp = record.expiresAt ? record.expiresAt.getTime() : 0;
  const active = exp > now && record.status !== 'REVOKED';

  return NextResponse.json({
    activated: active,
    status: record.status === 'REVOKED' ? 'REVOKED' : active ? 'ACTIVE' : 'EXPIRED',
    licenseType: record.licenseType,
    licenseId: record.id,
    issuedToEmail: record.issuedToEmail,
    expiresAt: record.expiresAt,
    daysRemaining: active ? Math.max(1, Math.ceil((exp - now) / 86400000)) : 0,
    activatedAt: record.activatedAt,
  });
}

export async function POST(req: NextRequest) {
  const session = await requireAdminFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await req.json();

    if (body?.action === 'START_TRIAL') {
      const existingTrial = await prisma.license.findFirst({
        where: { studioId: session.studioId, licenseType: 'TRIAL' },
      });
      if (existingTrial) {
        return NextResponse.json(
          { error: 'Trial has already been activated for this studio.' },
          { status: 400 }
        );
      }

      const expiresAt = new Date(Date.now() + 14 * 86400 * 1000);
      const trial = await prisma.license.create({
        data: {
          studioId: session.studioId,
          licenseKey: `LOCAL_TRIAL_${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
          licenseType: 'TRIAL',
          status: 'ACTIVE',
          issuedToEmail: session.email,
          maxVersion: '1.x',
          signature: 'LOCAL_TRIAL',
          expiresAt,
        },
      });

      await writeAuditLog({
        studioId: session.studioId,
        actorEmail: session.email,
        action: 'LICENSE_TRIAL_ACTIVATED',
        entityType: 'License',
        entityId: trial.id,
      });

      return NextResponse.json({
        success: true,
        activated: true,
        status: 'ACTIVE',
        licenseType: 'TRIAL',
        expiresAt,
        daysRemaining: 14,
      });
    }

    const licenseKey = typeof body?.licenseKey === 'string' ? body.licenseKey.trim() : '';
    const verified = verifySignedLicenseKey(licenseKey);
    if (!verified.valid || !verified.payload) {
      return NextResponse.json(
        { error: verified.reason || 'Invalid VowLens license key.', status: verified.status },
        { status: 400 }
      );
    }

    const saved = await prisma.license.upsert({
      where: { licenseKey },
      update: {
        studioId: session.studioId,
        status: verified.status === 'GRACE' ? 'ACTIVE' : verified.status,
        licenseType: verified.payload.licenseType,
        expiresAt: verified.payload.expiresAt ? new Date(verified.payload.expiresAt) : null,
      },
      create: {
        studioId: session.studioId,
        licenseKey,
        licenseType: verified.payload.licenseType,
        status: verified.status === 'GRACE' ? 'ACTIVE' : verified.status,
        issuedToEmail: verified.payload.email,
        maxVersion: `${verified.payload.maxMajorVersion}.x`,
        signature: verified.signature || '',
        expiresAt: verified.payload.expiresAt ? new Date(verified.payload.expiresAt) : null,
        graceUntil: verified.payload.expiresAt
          ? new Date(
              new Date(verified.payload.expiresAt).getTime() +
                (verified.payload.graceDays || 0) * 86400000
            )
          : null,
      },
    });

    await writeAuditLog({
      studioId: session.studioId,
      actorEmail: session.email,
      action: 'LICENSE_ACTIVATED',
      entityType: 'License',
      entityId: saved.id,
      details: `${verified.payload.licenseType} (${verified.payload.licenseId})`,
    });
    writeDiagnosticLog('INFO', 'LICENSE', `Activated ${verified.payload.licenseType} license ${verified.payload.licenseId}`, session.studioId);

    return NextResponse.json({
      success: true,
      activated: true,
      status: verified.status,
      licenseType: verified.payload.licenseType,
      licenseId: verified.payload.licenseId,
      studioName: verified.payload.studioName,
      expiresAt: verified.payload.expiresAt,
      daysRemaining: verified.daysRemaining ?? null,
    });
  } catch (err: any) {
    console.error('License activation error:', err);
    return NextResponse.json({ error: 'License activation failed.' }, { status: 500 });
  }
}
