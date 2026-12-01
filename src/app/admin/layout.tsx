import React from 'react';
import prisma from '@/lib/prisma';
import { getAdminSession } from '@/lib/auth';
import AdminShell from '@/components/AdminShell';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getAdminSession();

  if (!session) {
    return (
      <AdminShell initialAuth={{ authenticated: false }}>
        {children}
      </AdminShell>
    );
  }

  const [studio, license, drive] = await Promise.all([
    prisma.studio.findUnique({
      where: { id: session.studioId },
      select: { name: true, onboardingCompleted: true },
    }),
    prisma.license.findFirst({
      where: { studioId: session.studioId },
      orderBy: { activatedAt: 'desc' },
      select: { status: true, licenseType: true },
    }),
    prisma.googleDriveConnection.findUnique({
      where: { studioId: session.studioId },
      select: { status: true },
    }),
  ]);

  return (
    <AdminShell
      initialAuth={{
        authenticated: true,
        studioName: studio?.name || session.name,
        licenseStatus: license?.status || 'UNACTIVATED',
        licenseType: license?.licenseType || null,
        driveStatus: drive?.status || 'DISCONNECTED',
        onboardingCompleted: studio?.onboardingCompleted ?? true,
      }}
    >
      {children}
    </AdminShell>
  );
}
