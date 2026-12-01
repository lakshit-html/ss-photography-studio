import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  if (process.env.VOWLENS_CONFIRM_CLEAN !== 'YES_WIPE_LOCAL_DEV') {
    console.error(
      'Refusing to wipe database without explicit confirmation. Set VOWLENS_CONFIRM_CLEAN=YES_WIPE_LOCAL_DEV to clean a scratch dev DB.'
    );
    process.exit(1);
  }

  await prisma.faceEmbedding.deleteMany();
  await prisma.processingJob.deleteMany();
  await prisma.uploadJob.deleteMany();
  await prisma.ingestionLog.deleteMany();
  await prisma.photo.deleteMany();
  await prisma.guestAccessConfiguration.deleteMany();
  await prisma.event.deleteMany();
  console.log('Scratch dev event records cleaned.');
}

main()
  .catch((err) => {
    console.error('Clean error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
