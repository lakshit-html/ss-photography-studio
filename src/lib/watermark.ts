import sharp from 'sharp';
import fs from 'fs';

export interface WatermarkConfig {
  logoPath?: string;
  logoBuffer?: Buffer;
  studioName?: string;
  opacity: number; // 0.1 to 1.0
  sizePercentage: number; // 5 to 30 % of target image width
  position: 'BOTTOM_RIGHT' | 'BOTTOM_LEFT' | 'TOP_RIGHT' | 'TOP_LEFT' | 'CENTER';
}

function escapeXml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class ImageProcessor {
  /**
   * Generates a high quality thumbnail (fast loading for gallery grid).
   * Applies EXIF auto-rotation so mobile portrait/landscape thumbnails render upright.
   */
  public static async generateThumbnail(inputBuffer: Buffer, width = 600): Promise<Buffer> {
    return sharp(inputBuffer)
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .jpeg({ quality: 80, progressive: true })
      .toBuffer();
  }

  /**
   * Generates watermarked preview photo while preserving original photo untouched.
   */
  public static async generateWatermarkedPreview(
    originalBuffer: Buffer,
    config: WatermarkConfig
  ): Promise<Buffer> {
    const resizedBase = await sharp(originalBuffer)
      .rotate()
      .resize({ width: 1920, withoutEnlargement: true })
      .toBuffer();

    const resizedMeta = await sharp(resizedBase).metadata();
    const finalWidth = resizedMeta.width || 1920;
    const finalHeight = resizedMeta.height || 1080;

    let watermarkBuffer: Buffer | null = null;

    if (config.logoBuffer) {
      watermarkBuffer = config.logoBuffer;
    } else if (config.logoPath && fs.existsSync(config.logoPath)) {
      watermarkBuffer = await fs.promises.readFile(config.logoPath);
    }

    if (!watermarkBuffer) {
      const studioTitle = escapeXml((config.studioName || 'VOWLENS').toUpperCase());
      const svgText = `
        <svg width="420" height="80" xmlns="http://www.w3.org/2000/svg">
          <style>
            .brand { fill: #F5F1E8; font-family: 'Georgia', serif; font-size: 24px; font-weight: 700; letter-spacing: 4px; }
            .sub { fill: #C9A96E; font-family: sans-serif; font-size: 10px; letter-spacing: 3px; font-weight: 600; }
          </style>
          <text x="20" y="38" class="brand">${studioTitle}</text>
          <text x="22" y="58" class="sub">VOWLENS ARCHIVE PREVIEW</text>
        </svg>
      `;
      watermarkBuffer = Buffer.from(svgText);
    }

    const clampedSize = Math.min(30, Math.max(5, config.sizePercentage || 15));
    const clampedOpacity = Math.min(1, Math.max(0.1, config.opacity || 0.7));
    const targetWatermarkWidth = Math.max(120, Math.round((finalWidth * clampedSize) / 100));

    const preparedWatermark = await sharp(watermarkBuffer)
      .resize({ width: targetWatermarkWidth, withoutEnlargement: false })
      .composite([
        {
          input: Buffer.from([255, 255, 255, Math.round(clampedOpacity * 255)]),
          raw: { width: 1, height: 1, channels: 4 },
          tile: true,
          blend: 'dest-in',
        },
      ])
      .png()
      .toBuffer();

    const wmMeta = await sharp(preparedWatermark).metadata();
    const wmWidth = wmMeta.width || targetWatermarkWidth;
    const wmHeight = wmMeta.height || 60;
    const margin = Math.round(finalWidth * 0.025);

    let top = finalHeight - wmHeight - margin;
    let left = finalWidth - wmWidth - margin;

    switch (config.position) {
      case 'BOTTOM_LEFT':
        left = margin;
        top = finalHeight - wmHeight - margin;
        break;
      case 'TOP_RIGHT':
        left = finalWidth - wmWidth - margin;
        top = margin;
        break;
      case 'TOP_LEFT':
        left = margin;
        top = margin;
        break;
      case 'CENTER':
        left = Math.round((finalWidth - wmWidth) / 2);
        top = Math.round((finalHeight - wmHeight) / 2);
        break;
      case 'BOTTOM_RIGHT':
      default:
        left = finalWidth - wmWidth - margin;
        top = finalHeight - wmHeight - margin;
        break;
    }

    return sharp(resizedBase)
      .composite([
        {
          input: preparedWatermark,
          top: Math.max(0, top),
          left: Math.max(0, left),
          blend: 'over',
        },
      ])
      .jpeg({ quality: 86, progressive: true })
      .toBuffer();
  }

  /**
   * Inspects oriented image dimensions and metadata.
   */
  public static async getMetadata(buffer: Buffer) {
    const meta = await sharp(buffer).metadata();
    const isRotated90 = meta.orientation && [5, 6, 7, 8].includes(meta.orientation);
    const width = isRotated90 ? meta.height || 0 : meta.width || 0;
    const height = isRotated90 ? meta.width || 0 : meta.height || 0;
    return {
      width,
      height,
      format: meta.format || 'jpeg',
    };
  }
}
