const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');

const EXCLUDED_DIRS = new Set([
  'node_modules',
  '.next',
  '.git',
  'storage',
  'tether_inbox',
  'backups',
  '.vowlens',
  'dist',
  'dist-electron',
  'build/electron-app',
  'VowLens-Share-Bundle',
  '.firebase',
  'bin',
  'scratch',
  'public/uploads',
  'tests/fixtures',
]);

const EXCLUDED_FILES = new Set([
  '.env',
  '.env.local',
  '.env.production.local',
  'dev.db',
  'dev.db-journal',
]);

function shouldExclude(relPath) {
  const normalized = relPath.replace(/\\/g, '/');
  if (EXCLUDED_FILES.has(path.basename(normalized))) return true;
  if (normalized.endsWith('.zip') || normalized.endsWith('.db') || normalized.endsWith('.db-journal')) return true;
  for (const ex of EXCLUDED_DIRS) {
    if (normalized === ex || normalized.startsWith(`${ex}/`)) return true;
  }
  if (normalized.startsWith('uploader/') && normalized.endsWith('.json')) return true;
  return false;
}

function addFolder(zip, rootDir, currentDir) {
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const full = path.join(currentDir, entry.name);
    const rel = path.relative(rootDir, full).replace(/\\/g, '/');
    if (shouldExclude(rel)) continue;
    if (entry.isDirectory()) {
      addFolder(zip, rootDir, full);
    } else {
      zip.file(rel, fs.readFileSync(full));
    }
  }
}

async function run() {
  const root = path.resolve(__dirname, '..');
  const outPath = path.join(root, 'dist', 'VowLens-Source-Clean.zip');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const zip = new JSZip();
  addFolder(zip, root, root);
  const content = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  fs.writeFileSync(outPath, content);
  console.log(`Clean source archive written: ${outPath} (${(content.length / 1024 / 1024).toFixed(2)} MB)`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
