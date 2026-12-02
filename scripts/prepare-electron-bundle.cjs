const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const standaloneSrc = path.join(root, '.next', 'standalone');
const targetApp = path.join(root, 'build', 'electron-app');

if (!fs.existsSync(path.join(standaloneSrc, 'server.js'))) {
  console.error('Next.js standalone output missing. Run "npm run build" first.');
  process.exit(1);
}

console.log('Staging VowLens Electron bundle...');
fs.rmSync(targetApp, { recursive: true, force: true });
fs.mkdirSync(targetApp, { recursive: true });

function copyDirFiltered(src, dest, excludeFn = null) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (excludeFn && excludeFn(srcPath, entry.name)) continue;
    if (entry.isDirectory()) {
      copyDirFiltered(srcPath, destPath, excludeFn);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// 1. Copy Next.js standalone server (excluding local dev .env, dev.db, storage, public/uploads, logs, tests, scratch)
copyDirFiltered(standaloneSrc, targetApp, (_srcPath, name) => {
  return (
    name === '.env' ||
    name === '.env.local' ||
    name === 'dev.db' ||
    name === 'dev.db-journal' ||
    name === 'tests' ||
    name === 'scratch' ||
    name === 'tether_inbox' ||
    name.endsWith('.log')
  );
});

// Ensure no customer/dev storage or uploads leaked from standalone copy
fs.rmSync(path.join(targetApp, 'storage'), { recursive: true, force: true });
fs.rmSync(path.join(targetApp, 'public', 'uploads'), { recursive: true, force: true });
fs.rmSync(path.join(targetApp, 'prisma', 'dev.db'), { force: true });
fs.rmSync(path.join(targetApp, 'tests'), { recursive: true, force: true });
fs.rmSync(path.join(targetApp, 'scratch'), { recursive: true, force: true });

// 2. Copy .next/static
copyDirFiltered(path.join(root, '.next', 'static'), path.join(targetApp, '.next', 'static'));

// 3. Copy public/ (excluding public/uploads)
copyDirFiltered(path.join(root, 'public'), path.join(targetApp, 'public'), (_srcPath, name) => name === 'uploads');

// 4. Copy ONNX models
copyDirFiltered(path.join(root, 'models'), path.join(targetApp, 'models'));

// 5. Copy prisma schema & create clean initialized seed-vowlens.db
const targetPrismaDir = path.join(targetApp, 'prisma');
fs.mkdirSync(targetPrismaDir, { recursive: true });
fs.copyFileSync(path.join(root, 'prisma', 'schema.prisma'), path.join(targetPrismaDir, 'schema.prisma'));

const seedDbPath = path.join(targetPrismaDir, 'seed-vowlens.db');
const prismaBin = path.join(root, 'node_modules', 'prisma', 'build', 'index.js');
execFileSync(process.execPath, [prismaBin, 'db', 'push', '--skip-generate', '--schema', path.join(targetPrismaDir, 'schema.prisma')], {
  cwd: root,
  env: {
    ...process.env,
    DATABASE_URL: `file:${seedDbPath}`,
  },
  stdio: 'inherit',
});

// 6. Ensure critical native runtime packages are intact in staged node_modules
for (const pkg of ['.prisma', '@prisma', 'sharp', '@img', 'onnxruntime-node']) {
  const srcPkg = path.join(root, 'node_modules', pkg);
  const dstPkg = path.join(targetApp, 'node_modules', pkg);
  if (fs.existsSync(srcPkg) && !fs.existsSync(dstPkg)) {
    copyDirFiltered(srcPkg, dstPkg);
  }
}

// 7. Prune non-Windows-x64 and unused GPU/DirectML native binaries (VowLens runs ONNX on CPU)
const ortNapiRoot = path.join(targetApp, 'node_modules', 'onnxruntime-node', 'bin', 'napi-v6');
for (const unusedRel of ['darwin', 'linux', path.join('win32', 'arm64')]) {
  fs.rmSync(path.join(ortNapiRoot, unusedRel), { recursive: true, force: true });
}
for (const gpuDll of ['DirectML.dll', 'dxcompiler.dll']) {
  fs.rmSync(path.join(ortNapiRoot, 'win32', 'x64', gpuDll), { force: true });
}
const prismaClientDir = path.join(targetApp, 'node_modules', '.prisma', 'client');
if (fs.existsSync(prismaClientDir)) {
  for (const file of fs.readdirSync(prismaClientDir)) {
    if (file.includes('debian') || file.includes('rhel') || file.includes('darwin') || file.includes('linux')) {
      fs.rmSync(path.join(prismaClientDir, file), { force: true });
    }
  }
}

console.log(`Staged VowLens Electron runtime cleanly at ${targetApp}`);
