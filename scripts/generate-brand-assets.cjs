const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

/**
 * Builds a valid Windows multi-resolution .ico file containing embedded PNG frames.
 */
function buildIcoFromPngs(pngEntries) {
  const count = pngEntries.length;
  const headerSize = 6;
  const dirEntrySize = 16;
  let offset = headerSize + count * dirEntrySize;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Icon type
  header.writeUInt16LE(count, 4);

  const dirBuffers = [];
  const dataBuffers = [];

  for (const { size, buffer } of pngEntries) {
    const entry = Buffer.alloc(dirEntrySize);
    entry.writeUInt8(size >= 256 ? 0 : size, 0); // Width (0 = 256)
    entry.writeUInt8(size >= 256 ? 0 : size, 1); // Height (0 = 256)
    entry.writeUInt8(0, 2); // Color palette
    entry.writeUInt8(0, 3); // Reserved
    entry.writeUInt16LE(1, 4); // Color planes
    entry.writeUInt16LE(32, 6); // Bits per pixel
    entry.writeUInt32LE(buffer.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirBuffers.push(entry);
    dataBuffers.push(buffer);
    offset += buffer.length;
  }

  return Buffer.concat([header, ...dirBuffers, ...dataBuffers]);
}

async function main() {
  const brandDir = path.resolve(process.cwd(), 'public/brand');
  const buildDir = path.resolve(process.cwd(), 'build');
  fs.mkdirSync(brandDir, { recursive: true });
  fs.mkdirSync(buildDir, { recursive: true });

  const iconSvg = fs.readFileSync(path.join(brandDir, 'vowlens-icon.svg'));
  const sizes = [16, 32, 48, 64, 128, 256, 512];
  const icoEntries = [];

  for (const size of sizes) {
    const pngBuf = await sharp(iconSvg, { density: 300 })
      .resize(size, size)
      .png()
      .toBuffer();

    if ([64, 128, 256, 512].includes(size)) {
      fs.writeFileSync(path.join(brandDir, `vowlens-icon-${size}.png`), pngBuf);
    }
    if ([16, 32, 48, 64, 128, 256].includes(size)) {
      icoEntries.push({ size, buffer: pngBuf });
    }
  }

  const icoBuffer = buildIcoFromPngs(icoEntries);
  fs.writeFileSync(path.join(buildDir, 'icon.ico'), icoBuffer);
  fs.writeFileSync(path.join(process.cwd(), 'public', 'favicon.ico'), icoBuffer);
  fs.copyFileSync(path.join(brandDir, 'vowlens-icon-256.png'), path.join(buildDir, 'icon.png'));

  const wmSvg = fs.readFileSync(path.join(brandDir, 'vowlens-watermark.svg'));
  const wmPng = await sharp(wmSvg, { density: 200 }).png().toBuffer();
  fs.writeFileSync(path.join(brandDir, 'vowlens-watermark.png'), wmPng);

  console.log('Generated VowLens brand PNGs, watermark, public/favicon.ico, and build/icon.ico');
}

main().catch((err) => {
  console.error('Brand asset generation failed:', err);
  process.exit(1);
});
