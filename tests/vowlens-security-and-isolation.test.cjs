const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const {
  isValidDriveFileId,
  isValidIdentifier,
  resolveContainedPath,
  sanitizeFilenameSegment,
} = require('../src/lib/paths.ts');
const { verifySignedLicenseKey } = require('../src/lib/license.ts');
const { encryptSecret, decryptSecret } = require('../src/lib/crypto-vault.ts');
const {
  generatePkcePair,
  createPendingDriveOAuth,
  consumePendingDriveOAuth,
} = require('../src/lib/drive-oauth-state.ts');

async function run() {
  console.log('Running VowLens data-preservation, path-safety, crypto, and license checks...');

  // 1. Verify existing production SQLite data preservation
  const dbPath = path.resolve(__dirname, '..', 'prisma', 'dev.db');
  assert(fs.existsSync(dbPath), 'prisma/dev.db must exist');
  const prisma = new PrismaClient();
  try {
    const [eventCount, photoCount, faceCount, existingEvent, defaultStudio] = await Promise.all([
      prisma.event.count(),
      prisma.photo.count(),
      prisma.faceEmbedding.count(),
      prisma.event.findUnique({ where: { id: 'cmwtgw08k0000wj94qt1s2k1w' } }),
      prisma.studio.findUnique({ where: { id: 'studio_default' } }),
    ]);

    assert(eventCount >= 1, `Expected >= 1 Event, got ${eventCount}`);
    assert(photoCount >= 19, `Expected >= 19 preserved Photos, got ${photoCount}`);
    assert(faceCount >= 12, `Expected >= 12 preserved FaceEmbeddings, got ${faceCount}`);
    assert(existingEvent, 'Pre-existing Event cmwtgw08k0000wj94qt1s2k1w must be preserved');
    assert(defaultStudio, 'studio_default must exist');
  } finally {
    await prisma.$disconnect();
  }

  // 2. Path containment & Drive IDOR format validation
  assert.strictEqual(isValidDriveFileId('1aBcDeFgHiJkLmNoPqRsTuVwXyZ_01234'), true);
  assert.strictEqual(isValidDriveFileId('../etc/passwd'), false);
  assert.strictEqual(isValidDriveFileId('abc/def'), false);
  assert.strictEqual(isValidDriveFileId('short'), false);

  assert.strictEqual(isValidIdentifier('cmwtgw08k0000wj94qt1s2k1w'), true);
  assert.strictEqual(isValidIdentifier('../outside'), false);
  assert.strictEqual(isValidIdentifier('a\\b'), false);

  const base = path.resolve(__dirname, '..', 'storage', 'events');
  const safePath = resolveContainedPath(base, 'event1', 'originals', 'photo.jpg');
  assert(safePath.startsWith(base), 'Resolved path must stay contained');
  assert.throws(() => resolveContainedPath(base, '..', '..', 'secret.txt'), /Path traversal/);
  assert.strictEqual(sanitizeFilenameSegment('../../evil name?.jpg'), 'evil name?.jpg');

  // 3. Crypto vault AES-256-GCM roundtrip & tamper rejection
  const plain = 'refresh_token_test_123456';
  const encrypted = encryptSecret(plain);
  assert(encrypted.startsWith('v1:'), 'Encrypted payload should carry v1 version prefix');
  assert.strictEqual(decryptSecret(encrypted), plain);
  const tamperedCipher = encrypted.slice(0, -4) + 'AAAA';
  assert.throws(() => decryptSecret(tamperedCipher), 'Tampered ciphertext must fail authentication');

  // 4. Offline Ed25519 License tamper rejection
  const badKey = 'VL1.eyJsaWNlbnNlSWQiOiJ0ZXN0In0.invalid_sig';
  const verifyBad = verifySignedLicenseKey(badKey);
  assert.strictEqual(verifyBad.valid, false, 'Tampered license must be rejected');

  // 5. Google Drive PKCE + single-use loopback state verification
  const pkce = generatePkcePair();
  assert(pkce.codeVerifier.length >= 32 && pkce.codeChallenge.length >= 32, 'PKCE S256 pair must be generated');
  const state = createPendingDriveOAuth({
    studioId: 'studio_test',
    actorEmail: 'owner@test.local',
    clientId: 'test-client.apps.googleusercontent.com',
    clientSecret: '',
    redirectUri: 'http://127.0.0.1:3000/api/drive/callback',
    codeVerifier: pkce.codeVerifier,
    returnTo: '/admin/storage',
  });
  const consumed = consumePendingDriveOAuth(state);
  assert(consumed && consumed.studioId === 'studio_test', 'Pending Drive OAuth state must resolve');
  assert.strictEqual(consumePendingDriveOAuth(state), null, 'OAuth state must be single-use');

  console.log('✅ VowLens security, preservation, and crypto checks passed');
}

run().catch((err) => {
  console.error('❌ Security/preservation check failed:', err);
  process.exit(1);
});
