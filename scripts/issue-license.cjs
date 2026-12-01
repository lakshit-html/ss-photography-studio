/**
 * VOWLENSS — OFFLINE ED25519 LICENSE ISSUANCE TOOL (VENDOR ONLY)
 *
 * Keeps the Ed25519 private signing key strictly outside the distributed application.
 *
 * Usage:
 *   node scripts/issue-license.cjs --private-key <path.pem> --studio "Atelier Name" --email "owner@studio.com" --type STANDARD
 *   node scripts/issue-license.cjs --generate-keypair <out-dir>
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

function getArg(name) {
  const idx = process.argv.indexOf(name);
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  return null;
}

function signLicense(privateKeyPem, payload) {
  const payloadJson = JSON.stringify(payload);
  const payloadB64 = Buffer.from(payloadJson, 'utf8').toString('base64url');
  const sig = crypto.sign(null, Buffer.from(`VL1.${payloadB64}`, 'utf8'), privateKeyPem);
  return `VL1.${payloadB64}.${sig.toString('base64url')}`;
}

function main() {
  const genDir = getArg('--generate-keypair');
  if (genDir) {
    fs.mkdirSync(genDir, { recursive: true });
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    fs.writeFileSync(path.join(genDir, 'vowlens-vendor-private.pem'), privateKey, { mode: 0o600 });
    fs.writeFileSync(path.join(genDir, 'vowlens-vendor-public.pem'), publicKey, 'utf8');
    console.log('Generated vendor Ed25519 keypair in:', path.resolve(genDir));
    console.log('Embed ONLY the public key inside src/lib/license.ts or VOWLENS_LICENSE_PUBLIC_KEY.');
    return;
  }

  const keyPath = getArg('--private-key');
  const studioName = getArg('--studio');
  const email = getArg('--email');
  const licenseType = (getArg('--type') || 'STANDARD').toUpperCase();
  const days = getArg('--days') ? parseInt(getArg('--days'), 10) : licenseType === 'TRIAL' ? 14 : null;
  const maxMajorVersion = parseInt(getArg('--max-version') || '1', 10);
  const graceDays = parseInt(getArg('--grace-days') || '7', 10);

  if (!keyPath || !studioName || !email) {
    console.log('Usage:');
    console.log('  node scripts/issue-license.cjs --private-key <path.pem> --studio "Studio Name" --email "studio@example.com" [--type TRIAL|STANDARD|LIFETIME] [--days 365] [--grace-days 7]');
    console.log('  node scripts/issue-license.cjs --generate-keypair <out-dir>');
    process.exit(1);
  }

  if (!['TRIAL', 'STANDARD', 'LIFETIME'].includes(licenseType)) {
    throw new Error(`Invalid license type: ${licenseType}`);
  }

  const privateKeyPem = fs.readFileSync(path.resolve(keyPath), 'utf8');
  const now = new Date();
  const expiresAt =
    licenseType === 'LIFETIME' || !days
      ? null
      : new Date(now.getTime() + days * 86400 * 1000).toISOString();

  const payload = {
    licenseId: `VL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    studioName,
    email,
    licenseType,
    maxMajorVersion,
    issuedAt: now.toISOString(),
    expiresAt,
    graceDays,
  };

  const licenseKey = signLicense(privateKeyPem, payload);
  console.log('\n=== VowLens Signed License Issued ===');
  console.log('License ID: ', payload.licenseId);
  console.log('Studio:     ', payload.studioName);
  console.log('Email:      ', payload.email);
  console.log('Type:       ', payload.licenseType);
  console.log('Expires At: ', payload.expiresAt || 'Never (Perpetual)');
  console.log('\nLicense Key:\n' + licenseKey + '\n');
}

if (require.main === module) {
  main();
}

module.exports = { signLicense };
