import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const studioId = 'studio_default';
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@vowlens.local';
  const seedPassword = process.env.ADMIN_SEED_PASSWORD || process.env.ADMIN_PASSWORD;

  if (!seedPassword) {
    console.log('Skipping AdminUser creation: set ADMIN_SEED_PASSWORD to seed an admin account.');
  }

  await prisma.studio.upsert({
    where: { id: studioId },
    update: {},
    create: {
      id: studioId,
      name: 'VowLens Demo Studio',
      slug: 'vowlens-demo-studio',
      email: adminEmail,
      onboardingCompleted: true,
      onboardingStep: 8,
    },
  });

  if (seedPassword) {
    const passwordHash = await bcrypt.hash(seedPassword, 12);
    await prisma.adminUser.upsert({
      where: { email: adminEmail },
      update: { passwordHash, studioId },
      create: {
        email: adminEmail,
        name: 'Studio Owner',
        role: 'OWNER',
        studioId,
        passwordHash,
      },
    });
  }

  await prisma.watermarkSettings.upsert({
    where: { id: `wm_${studioId}` },
    update: {},
    create: {
      id: `wm_${studioId}`,
      studioId,
      studioName: 'VowLens Demo Studio',
      opacity: 0.7,
      sizePercentage: 15,
      position: 'BOTTOM_RIGHT',
      applyToAll: true,
      allowOriginalDownload: true,
    },
  });

  console.log('VowLens studio seed complete.');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
