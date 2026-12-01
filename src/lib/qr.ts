import QRCode from 'qrcode';

export interface QROptions {
  width?: number;
  margin?: number;
  color?: {
    dark?: string;
    light?: string;
  };
}

export interface PrintablePosterOptions {
  studioName?: string;
  headline?: string;
  footerNote?: string;
  steps?: string[];
  theme?: 'ivory' | 'midnight';
}

function escapeXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class QRCodeService {
  /**
   * Generates Data URL (PNG base64) for display and download.
   */
  public static async generateDataUrl(
    url: string,
    options: QROptions = {}
  ): Promise<string> {
    return QRCode.toDataURL(url, {
      width: options.width || 400,
      margin: options.margin || 2,
      color: {
        dark: options.color?.dark || '#10131C',
        light: options.color?.light || '#F5F1E8',
      },
      errorCorrectionLevel: 'H',
    });
  }

  /**
   * Generates clean SVG string for high-res vector printing.
   */
  public static async generateSvg(
    url: string,
    options: QROptions = {}
  ): Promise<string> {
    return QRCode.toString(url, {
      type: 'svg',
      width: options.width || 400,
      margin: options.margin || 2,
      color: {
        dark: options.color?.dark || '#10131C',
        light: options.color?.light || '#FFFFFF',
      },
      errorCorrectionLevel: 'H',
    });
  }

  /**
   * Generates a printable A4/Easel Wedding QR Poster (SVG) with safe XML escaping.
   */
  public static async generatePrintablePosterSvg(
    eventTitle: string,
    eventDateFormatted: string,
    venue: string,
    eventUrl: string,
    options: PrintablePosterOptions = {}
  ): Promise<string> {
    const isMidnight = options.theme === 'midnight';
    const bg = isMidnight ? '#10131C' : '#F5F1E8';
    const cardBg = isMidnight ? '#181C26' : '#FFFFFF';
    const ink = isMidnight ? '#F5F1E8' : '#10131C';
    const muted = isMidnight ? '#9CA3AF' : '#555A66';
    const border = isMidnight ? '#C9A96E' : '#D9CCA8';
    const gold = '#C9A96E';

    const qrSvg = await this.generateSvg(eventUrl, {
      width: 320,
      margin: 1,
      color: { dark: '#10131C', light: '#FFFFFF' },
    });

    const innerQr = qrSvg
      .replace(/<svg[^>]*>/, '')
      .replace('</svg>', '');

    const studioHeader = escapeXml((options.studioName || 'VOWLENS').toUpperCase());
    const safeTitle = escapeXml((eventTitle || 'Wedding Celebration').toUpperCase());
    const safeDate = escapeXml(eventDateFormatted || '');
    const safeVenue = escapeXml((venue || '').toUpperCase());
    const dateVenueLine = safeVenue ? `${safeDate} • ${safeVenue}` : safeDate;
    const headline = escapeXml(options.headline || 'Find Your Wedding Photos');
    const steps = (
      options.steps && options.steps.length > 0
        ? options.steps
        : [
            '1. Scan the QR code.',
            '2. Take a selfie.',
            '3. Find your moments.',
            '4. Download your photographs.',
          ]
    ).map(escapeXml);
    const footerNote = escapeXml(options.footerNote || 'VowLens — Every moment. Every guest. Found.');

    return `
      <svg width="800" height="1130" viewBox="0 0 800 1130" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <style>
            .title { font-family: 'Playfair Display', Georgia, serif; font-size: 36px; fill: ${ink}; text-anchor: middle; font-weight: 700; letter-spacing: 2px; }
            .date-venue { font-family: 'Inter', system-ui, sans-serif; font-size: 13px; fill: ${muted}; text-anchor: middle; letter-spacing: 2.5px; font-weight: 500; }
            .instruction-header { font-family: 'Playfair Display', Georgia, serif; font-size: 26px; fill: ${ink}; text-anchor: middle; font-weight: 600; }
            .instruction-sub { font-family: 'Inter', system-ui, sans-serif; font-size: 15px; fill: ${muted}; text-anchor: middle; }
            .brand-logo { font-family: 'Playfair Display', Georgia, serif; font-size: 18px; fill: ${ink}; text-anchor: middle; letter-spacing: 6px; font-weight: 700; }
            .brand-sub { font-family: 'Inter', system-ui, sans-serif; font-size: 10px; fill: ${gold}; text-anchor: middle; letter-spacing: 3px; font-weight: 600; }
          </style>
          <filter id="shadow" x="-5%" y="-5%" width="110%" height="110%">
            <feDropShadow dx="0" dy="8" stdDeviation="14" flood-opacity="0.12"/>
          </filter>
        </defs>

        <rect width="800" height="1130" fill="${bg}"/>
        <rect x="30" y="30" width="740" height="1070" rx="8" fill="none" stroke="${border}" stroke-opacity="0.6" stroke-width="1.5"/>
        <rect x="42" y="42" width="716" height="1046" rx="4" fill="none" stroke="${border}" stroke-opacity="0.35" stroke-width="0.75"/>

        <g transform="translate(376 62)">
          <circle cx="18" cy="20" r="13" stroke="${gold}" stroke-width="2.4" fill="none"/>
          <circle cx="29" cy="20" r="10" stroke="${ink}" stroke-width="2" fill="none"/>
          <circle cx="18" cy="20" r="3.5" fill="${gold}"/>
        </g>

        <text x="400" y="132" class="brand-logo">${studioHeader}</text>
        <text x="400" y="154" class="brand-sub">POWERED BY VOWLENS</text>
        <line x1="355" y1="170" x2="445" y2="170" stroke="${gold}" stroke-width="1.5"/>

        <text x="400" y="250" class="title">${safeTitle}</text>
        <text x="400" y="286" class="date-venue">${dateVenueLine}</text>

        <g filter="url(#shadow)">
          <rect x="210" y="340" width="380" height="380" rx="16" fill="${cardBg}" stroke="${border}" stroke-opacity="0.4" stroke-width="1"/>
          <rect x="230" y="360" width="340" height="340" rx="10" fill="#FFFFFF"/>
        </g>

        <g transform="translate(240, 370)">
          ${innerQr}
        </g>

        <text x="400" y="790" class="instruction-header">${headline}</text>
        ${steps
          .slice(0, 4)
          .map(
            (step, idx) =>
              `<text x="400" y="${832 + idx * 30}" class="instruction-sub">${step}</text>`
          )
          .join('\n        ')}

        <line x1="270" y1="985" x2="530" y2="985" stroke="${border}" stroke-opacity="0.5" stroke-width="1"/>
        <text x="400" y="1026" font-family="'Inter', sans-serif" font-size="12" fill="${gold}" text-anchor="middle" letter-spacing="1.5">
          ${footerNote}
        </text>
      </svg>
    `;
  }
}
