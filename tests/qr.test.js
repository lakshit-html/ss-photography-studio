const assert = require('assert');
const { QRCodeService } = require('../src/lib/qr.ts');

async function testQR() {
  console.log('Testing QRCodeService (VowLens branding & XML escaping)...');
  const testUrl = 'https://vowlens.app/event/sample-wedding';

  const dataUrl = await QRCodeService.generateDataUrl(testUrl);
  assert(dataUrl.startsWith('data:image/png;base64,'), 'Data URL should be valid base64 PNG');

  const svg = await QRCodeService.generateSvg(testUrl);
  assert(svg.includes('<svg') && svg.includes('</svg>'), 'SVG output should be valid SVG');

  const poster = await QRCodeService.generatePrintablePosterSvg(
    'Ananya & Vikram <Wedding>',
    'November 15, 2026',
    'Udaipur & Jaipur',
    testUrl,
    { studioName: 'Lumiere Studio', theme: 'ivory' }
  );
  assert(poster.includes('<svg') && poster.includes('VOWLENS'), 'Poster should include VOWLENS branding');
  assert(!poster.includes('SS PHOTOGRAPHY'), 'Poster must not contain legacy SS PHOTOGRAPHY branding');
  assert(poster.includes('Ananya &amp; Vikram &lt;Wedding&gt;'), 'Poster must XML-escape event titles');
  assert(poster.includes('Lumiere Studio'), 'Poster should render studio name');

  console.log('✅ QRCodeService tests passed');
}

testQR().catch((err) => {
  console.error('❌ QRCodeService test failed:', err);
  process.exit(1);
});
