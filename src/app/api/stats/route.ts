import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdminFromRequest } from '@/lib/auth';
import { GoogleDriveAdapter } from '@/lib/gdrive';
import { verifySignedLicenseKey } from '@/lib/license';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const admin = await requireAdminFromRequest(req);
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const studioId = admin.studioId;

    const [
      eventCount,
      activeEventCount,
      photoCount,
      events,
      recentIngestions,
      recentEvents,
      totalFaces,
      pendingJobs,
      processingJobs,
      failedJobs,
      pendingUploads,
      driveConn,
      licenseRecord,
      studio,
    ] = await Promise.all([
      prisma.event.count({ where: { studioId } }),
      prisma.event.count({ where: { studioId, status: 'ACTIVE' } }),
      prisma.photo.count({ where: { studioId } }),
      prisma.event.findMany({ where: { studioId }, select: { usedStorageBytes: true } }),
      prisma.ingestionLog.findMany({
        where: { studioId },
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: { event: { select: { title: true } } },
      }),
      prisma.event.findMany({
        where: { studioId },
        take: 5,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          title: true,
          slug: true,
          eventType: true,
          eventDate: true,
          status: true,
          _count: { select: { photos: true } },
        },
      }),
      prisma.faceEmbedding.count({ where: { studioId } }),
      prisma.processingJob.count({ where: { studioId, status: 'PENDING' } }),
      prisma.processingJob.count({ where: { studioId, status: 'PROCESSING' } }),
      prisma.processingJob.count({ where: { studioId, status: 'FAILED' } }),
      prisma.uploadJob.count({ where: { studioId, status: { in: ['PENDING', 'UPLOADING'] } } }),
      prisma.googleDriveConnection.findUnique({
        where: { studioId },
        select: { status: true, accountEmail: true, storageQuotaTotalBytes: true, storageQuotaUsedBytes: true },
      }),
      prisma.license.findFirst({ where: { studioId }, orderBy: { activatedAt: 'desc' } }),
      prisma.studio.findUnique({ where: { id: studioId }, select: { name: true, onboardingCompleted: true } }),
    ]);

    const totalStorageBytes = events.reduce((acc, e) => acc + Number(e.usedStorageBytes), 0);

    let licenseStatus = 'UNACTIVATED';
    let licenseType: string | null = null;
    if (licenseRecord) {
      if (licenseRecord.licenseKey.startsWith('VL1.')) {
        const verified = verifySignedLicenseKey(licenseRecord.licenseKey);
        licenseStatus = verified.status;
        licenseType = verified.payload?.licenseType || licenseRecord.licenseType;
      } else {
        const active = !!(licenseRecord.expiresAt && licenseRecord.expiresAt.getTime() > Date.now());
        licenseStatus = licenseRecord.status === 'REVOKED' ? 'REVOKED' : active ? 'ACTIVE' : 'EXPIRED';
        licenseType = licenseRecord.licenseType;
      }
    }

    const driveConfigured = await GoogleDriveAdapter.isConfiguredForStudio(studioId);

    return NextResponse.json({
      softwareVersion: '1.0.0',
      studioName: studio?.name || 'VowLens Studio',
      onboardingCompleted: studio?.onboardingCompleted ?? false,
      events: {
        total: eventCount,
        active: activeEventCount,
        recent: recentEvents.map((e) => ({
          ...e,
          photoCount: e._count.photos,
        })),
      },
      photos: {
        total: photoCount,
        facesIndexed: totalFaces,
      },
      queues: {
        pendingProcessing: pendingJobs,
        activeProcessing: processingJobs,
        failedProcessing: failedJobs,
        pendingUploads,
      },
      drive: {
        connected: driveConfigured,
        status: driveConn?.status || (driveConfigured ? 'CONNECTED' : 'DISCONNECTED'),
        accountEmail: driveConn?.accountEmail || null,
        quotaUsedBytes: driveConn?.storageQuotaUsedBytes ? Number(driveConn.storageQuotaUsedBytes) : null,
        quotaTotalBytes: driveConn?.storageQuotaTotalBytes ? Number(driveConn.storageQuotaTotalBytes) : null,
      },
      license: {
        status: licenseStatus,
        licenseType,
      },
      storage: {
        usedBytes: totalStorageBytes,
        usedMB: Number((totalStorageBytes / (1024 * 1024)).toFixed(2)),
        usedGB: Number((totalStorageBytes / (1024 * 1024 * 1024)).toFixed(3)),
      },
      recentIngestions,
    });
  } catch (err: any) {
    console.error('Fetch stats error:', err);
    return NextResponse.json({ error: 'Failed to fetch statistics' }, { status: 500 });
  }
}
