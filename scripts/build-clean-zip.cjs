const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');
const { addFolder } = require('./pack-archive.cjs');

const MAX_SHARE_ZIP_BYTES = 400 * 1000 * 1000; // Strict 400 MB decimal ceiling

async function run() {
  const root = path.resolve(__dirname, '..');
  const distDir = path.join(root, 'dist');
  const distElectronDir = path.join(root, 'dist-electron');
  fs.mkdirSync(distDir, { recursive: true });

  // Remove temporary duplicate folder if present so workspace stays lean
  const legacyBundleDir = path.join(root, 'VowLens-Share-Bundle');
  if (fs.existsSync(legacyBundleDir)) {
    fs.rmSync(legacyBundleDir, { recursive: true, force: true });
  }

  const installerName = 'VowLens Setup 1.0.0.exe';
  const installerPath = path.join(distElectronDir, installerName);
  const outPath = path.join(distDir, 'VowLens-Share-Bundle.zip');

  const zip = new JSZip();

  if (fs.existsSync(installerPath)) {
    const exeSizeMB = (fs.statSync(installerPath).size / 1000 / 1000).toFixed(2);
    console.log(`Adding Windows installer (${exeSizeMB} MB)...`);
    // NSIS installer is already LZMA-compressed; STORE keeps packaging fast without inflation.
    zip.file(`installer/${installerName}`, fs.readFileSync(installerPath), { compression: 'STORE' });
  } else {
    console.warn(`Warning: ${installerPath} not found. Run "npm run desktop:build" before bundling installer.`);
  }

  console.log('Adding clean VowLens source tree...');
  addFolder(zip, root, root, 'source');

  const readmeText = [
    'VowLens Studio — Share Bundle',
    '============================',
    '',
    '1. Windows Desktop Installer:',
    '   Run installer\\VowLens Setup 1.0.0.exe to install VowLens Studio on Windows 10/11 (x64, 8 GB RAM+).',
    '',
    '2. Clean Source Code (source\\):',
    '   Run inside source\\:',
    '     npm install',
    '     npm run build',
    '     npm run live',
    '',
    '3. Cloud 24/7 Deploy Guide:',
    '   See source\\docs\\CLOUD_24_7_DEPLOY.md and source\\render.yaml.',
  ].join('\r\n');
  zip.file('README.txt', readmeText, { compression: 'DEFLATE', compressionOptions: { level: 9 } });

  const content = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  if (content.length > MAX_SHARE_ZIP_BYTES) {
    throw new Error(
      `Share bundle size ${(content.length / 1000 / 1000).toFixed(2)} MB exceeds strict 400.00 MB limit (${MAX_SHARE_ZIP_BYTES} bytes).`
    );
  }

  fs.writeFileSync(outPath, content);
  console.log(
    `Share bundle written: ${outPath} (${content.length} bytes | ${(content.length / 1000 / 1000).toFixed(2)} MB decimal | ${(content.length / 1024 / 1024).toFixed(2)} MiB)`
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
