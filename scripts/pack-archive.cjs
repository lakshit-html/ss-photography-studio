const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');

const EXCLUDED_DIRS = new Set([
  'node_modules',
  '.next',
  '.git',
  '.agents',
  '.firebase',
  'storage',
  'tether_inbox',
  'backups',
  '.vowlens',
  'dist',
  'dist-electron',
  'build/electron-app',
  'VowLens-Share-Bundle',
  'bin',
  'scratch',
  'public/uploads',
  'uploads',
]);

const EXCLUDED_FILES = new Set([
  '.env',
  '.env.local',
  '.env.production.local',
  'dev.db',
  'dev.db-journal',
  'LIVE_URL.txt',
  'tsconfig.tsbuildinfo',
  'test-output.css',
  'runtime-secrets.json',
]);

function shouldExclude(relPath) {
  const normalized = relPath.replace(/\\/g, '/');
  const base = path.basename(normalized);
  if (EXCLUDED_FILES.has(base)) return true;
  if (
    normalized.endsWith('.zip') ||
    normalized.endsWith('.db') ||
    normalized.endsWith('.db-journal') ||
    normalized.endsWith('.db-wal') ||
    normalized.endsWith('.db-shm') ||
    normalized.endsWith('.log') ||
    normalized.endsWith('.pid')
  ) {
    return true;
  }
  for (const ex of EXCLUDED_DIRS) {
    if (normalized === ex || normalized.startsWith(`${ex}/`)) return true;
  }
  if (normalized.startsWith('uploader/') && normalized.endsWith('.json')) return true;
  return false;
}

function addFolder(zip, rootDir, currentDir, prefix = '') {
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const full = path.join(currentDir, entry.name);
    const rel = path.relative(rootDir, full).replace(/\\/g, '/');
    if (shouldExclude(rel)) continue;
    if (entry.isDirectory()) {
      addFolder(zip, rootDir, full, prefix);
    } else {
      const zipPath = prefix ? `${prefix}/${rel}` : rel;
      zip.file(zipPath, fs.readFileSync(full), { compression: 'DEFLATE', compressionOptions: { level: 9 } });
    }
  }
}

async function run() {
  const root = path.resolve(__dirname, '..');
  const outPath = path.join(root, 'dist', 'VowLens-Source-Clean.zip');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const zip = new JSZip();
  addFolder(zip, root, root);
  const content = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
  fs.writeFileSync(outPath, content);
  console.log(`Clean source archive written: ${outPath} (${(content.length / 1000 / 1000).toFixed(2)} MB)`);
}

if (require.main === module) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { addFolder, shouldExclude };
