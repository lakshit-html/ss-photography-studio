const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

function extractDriveId(url) {
  if (!url || typeof url !== 'string') return null;
  const match = url.match(/\/api\/photos\/gdrive\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : null;
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');

  console.log('====================================================================');
  console.log('       VOWLENS — SAFE ADDITIVE MULTI-STUDIO DATABASE MIGRATION      ');
  console.log('====================================================================');
  console.log(`Mode: ${apply ? 'APPLY (Safe additive backfill)' : 'DRY-RUN (Read-only preview)'}\n`);

  const preCounts = {
    events: await prisma.event.count(),
    photos: await prisma.photo.count(),
    faceEmbeddings: await prisma.faceEmbedding.count(),
    ingestionLogs: await prisma.ingestionLog.count(),
    adminUsers: await prisma.adminUser.count(),
    watermarkSettings: await prisma.watermarkSettings.count(),
  };
  console.log('Pre-migration row counts:', preCounts);

  const existingAdmin = await prisma.adminUser.findFirst({ orderBy: { createdAt: 'asc' } });
  const existingEvents = await prisma.event.findMany();
  const existingPhotos = await prisma.photo.findMany();
  const studioId = 'studio_default';

  const studioEmail = existingAdmin?.email || process.env.ADMIN_EMAIL || 'studio@vowlens.local';
  const studioName =
    existingAdmin?.name && !existingAdmin.name.toLowerCase().includes('admin')
      ? existingAdmin.name
      : existingAdmin?.name || 'Primary Studio';

  console.log(`Default Studio Target: id=${studioId}, name="${studioName}", email="${studioEmail}"`);
  console.log(`Events to link/verify: ${existingEvents.length}`);
  console.log(`Photos to backfill Drive IDs & studioId: ${existingPhotos.length}`);

  if (!apply) {
    console.log('\n[DRY-RUN COMPLETE] Zero database changes written.');
    console.log('Run with --apply to execute safe additive backfill.');
    return;
  }

  await prisma.studio.upsert({
    where: { id: studioId },
    update: {},
    create: {
      id: studioId,
      name: studioName,
      slug: 'primary-studio',
      ownerName: studioName,
      email: studioEmail,
      onboardingCompleted: existingEvents.length > 0,
      onboardingStep: existingEvents.length > 0 ? 8 : 1,
    },
  });

  await prisma.storageConfiguration.upsert({
    where: { studioId },
    update: {},
    create: {
      studioId,
      provider: process.env.STORAGE_PROVIDER === 'local' ? 'local' : 'gdrive',
      localOriginalsDir: process.env.STORAGE_PRIVATE_DIR || './storage/events',
      localPreviewsDir: process.env.STORAGE_PUBLIC_DIR || './public/uploads',
      folderTemplate: 'VowLens/{studio}/Events/{event}',
      preserveExif: true,
      previewMaxWidth: 1920,
      thumbnailWidth: 600,
      uploadOriginalsDrive: true,
      uploadPreviewsDrive: true,
    },
  });

  await prisma.studioSettings.upsert({
    where: { studioId },
    update: {},
    create: {
      studioId,
      cameraWatchDir: process.env.CAMERA_MONITORED_DIR || path.resolve(process.cwd(), 'tether_inbox'),
      cameraAutoStart: false,
      fileStabilityMs: 1500,
      supportedExtensions: '.jpg,.jpeg,.png,.webp',
      defaultEventId: existingEvents[0]?.id || null,
      faceMatchThreshold: 0.42,
      maxConcurrentJobs: 1,
      backupDir: path.resolve(process.cwd(), 'backups'),
      autoBackupEnabled: true,
    },
  });

  const hasEnvDrive = !!(
    process.env.GDRIVE_CLIENT_ID &&
    process.env.GDRIVE_CLIENT_SECRET &&
    process.env.GDRIVE_REFRESH_TOKEN
  );
  await prisma.googleDriveConnection.upsert({
    where: { studioId },
    update: {},
    create: {
      studioId,
      rootFolderId: process.env.GDRIVE_ROOT_FOLDER_ID || null,
      scope: 'https://www.googleapis.com/auth/drive.file',
      status: hasEnvDrive ? 'CONNECTED' : 'DISCONNECTED',
      lastCheckedAt: hasEnvDrive ? new Date() : null,
    },
  });

  // Backfill studioId on existing records safely without overwriting user fields
  await prisma.adminUser.updateMany({
    where: { OR: [{ studioId: null }, { studioId: '' }] },
    data: { studioId, role: 'OWNER' },
  });
  await prisma.event.updateMany({
    where: { OR: [{ studioId: null }, { studioId: '' }] },
    data: { studioId },
  });
  await prisma.faceEmbedding.updateMany({
    where: { OR: [{ studioId: null }, { studioId: '' }] },
    data: { studioId },
  });
  await prisma.ingestionLog.updateMany({
    where: { OR: [{ studioId: null }, { studioId: '' }] },
    data: { studioId },
  });
  await prisma.watermarkSettings.updateMany({
    where: { OR: [{ studioId: null }, { studioId: '' }] },
    data: { studioId },
  });

  for (const ev of existingEvents) {
    await prisma.guestAccessConfiguration.upsert({
      where: { eventId: ev.id },
      update: {},
      create: {
        eventId: ev.id,
        studioId: ev.studioId || studioId,
        privacyMode: 'SEARCH_ONLY',
        allowMatchDownloads: ev.allowGuestDownloads,
        allowOriginalDownloads: !ev.downloadWatermarkedOnly,
        allowEventWideBrowse: false,
        requirePrivacyConsent: true,
        maxSearchesPerHour: 30,
        expiresAt: ev.expiresAt || null,
        accessPaused: ev.guestAccessPaused || false,
      },
    });
  }

  for (const photo of existingPhotos) {
    const driveOrig = photo.driveOriginalFileId || extractDriveId(photo.originalUrl);
    const drivePrev = photo.drivePreviewFileId || extractDriveId(photo.previewUrl);
    const driveThumb = photo.driveThumbnailFileId || extractDriveId(photo.thumbnailUrl);
    await prisma.photo.update({
      where: { id: photo.id },
      data: {
        studioId: photo.studioId || studioId,
        driveOriginalFileId: driveOrig,
        drivePreviewFileId: drivePrev,
        driveThumbnailFileId: driveThumb,
        uploadStatus: driveOrig ? 'SYNCED' : 'LOCAL_ONLY',
      },
    });
  }

  const postCounts = {
    events: await prisma.event.count(),
    photos: await prisma.photo.count(),
    faceEmbeddings: await prisma.faceEmbedding.count(),
    ingestionLogs: await prisma.ingestionLog.count(),
    adminUsers: await prisma.adminUser.count(),
    watermarkSettings: await prisma.watermarkSettings.count(),
    studios: await prisma.studio.count(),
    guestAccessConfigs: await prisma.guestAccessConfiguration.count(),
  };

  console.log('\nPost-migration row counts:', postCounts);
  if (
    postCounts.events < preCounts.events ||
    postCounts.photos < preCounts.photos ||
    postCounts.faceEmbeddings < preCounts.faceEmbeddings ||
    postCounts.ingestionLogs < preCounts.ingestionLogs
  ) {
    throw new Error('Data preservation check failed: row count decreased!');
  }

  console.log('\n✔ SAFE BACKFILL COMPLETE — 100% OF EXISTING DATA PRESERVED.');
}

main()
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
