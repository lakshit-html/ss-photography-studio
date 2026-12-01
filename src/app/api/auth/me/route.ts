import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdminFromRequest } from '@/lib/auth';
import { verifySignedLicenseKey } from '@/lib/license';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = await requireAdminFromRequest(req);
  if (!session) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  const [studio, licenseRecord, driveConn] = await Promise.all([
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
    prisma.license.findFirst({
      where: { studioId: session.studioId },
      orderBy: { activatedAt: 'desc' },
    }),
    prisma.googleDriveConnection.findUnique({
      where: { studioId: session.studioId },
      select: {
        status: true,
        accountEmail: true,
        accountName: true,
        rootFolderId: true,
      },
    }),
  ]);

  let licenseSummary: any = { status: 'UNACTIVATED', licenseType: null, valid: false };
  if (licenseRecord) {
    if (licenseRecord.licenseKey.startsWith('VL1.')) {
      const verified = verifySignedLicenseKey(licenseRecord.licenseKey);
      licenseSummary = {
        status: verified.status,
        valid: verified.valid,
        licenseType: verified.payload?.licenseType || licenseRecord.licenseType,
        expiresAt: verified.payload?.expiresAt || licenseRecord.expiresAt,
        daysRemaining: verified.daysRemaining ?? null,
        licenseId: verified.payload?.licenseId || licenseRecord.id,
        reason: verified.reason,
      };
    } else if (licenseRecord.licenseType === 'TRIAL') {
      const now = Date.now();
      const exp = licenseRecord.expiresAt ? licenseRecord.expiresAt.getTime() : 0;
      const active = exp > now && licenseRecord.status !== 'REVOKED';
      licenseSummary = {
        status: licenseRecord.status === 'REVOKED' ? 'REVOKED' : active ? 'ACTIVE' : 'EXPIRED',
        valid: active,
        licenseType: 'TRIAL',
        expiresAt: licenseRecord.expiresAt,
        daysRemaining: active ? Math.max(1, Math.ceil((exp - now) / 86400000)) : 0,
        licenseId: licenseRecord.id,
      };
    }
  }

  return NextResponse.json({
    authenticated: true,
    user: session,
    studio,
    license: licenseSummary,
    drive: driveConn || { status: 'DISCONNECTED' },
  });
}
