import { NextRequest, NextResponse } from 'next/server';
import { requireStudioOrIngestAuth } from '@/lib/auth';
import { EventNotFoundError, resolveTargetEvent } from '@/lib/event-resolver';
import { processAndIngestPhoto } from '@/lib/processing-engine';
import { isValidDriveFileId } from '@/lib/paths';
import { GoogleDriveAdapter } from '@/lib/gdrive';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 30 * 1024 * 1024;

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioOrIngestAuth(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized: Valid studio session or ingest key required' }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const rawEventId = formData.get('eventId') as string | null;
    const source = (formData.get('source') as string) || (auth.viaIngestKey ? 'CAMERA_TETHER' : 'MANUAL');
    const sourceDevice = (formData.get('sourceDevice') as string) || 'VowLens Studio';

    const originalDriveFileId = (formData.get('originalDriveFileId') as string) || '';
    const originalSafeFilename = (formData.get('originalSafeFilename') as string) || '';
    const originalSha256 = (formData.get('originalSha256') as string) || '';
    const originalFilenameOverride = (formData.get('originalFilename') as string) || '';
    const originalFileSizeRaw = Number(formData.get('originalFileSize') || 0);
    const originalWidthRaw = Number(formData.get('originalWidth') || 0);
    const originalHeightRaw = Number(formData.get('originalHeight') || 0);

    if (!file) {
      return NextResponse.json({ error: 'No image file provided' }, { status: 400 });
    }
    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: 'File exceeds maximum 30 MB per-request limit' }, { status: 413 });
    }

    if (originalDriveFileId) {
      if (!isValidDriveFileId(originalDriveFileId)) {
        return NextResponse.json({ error: 'Invalid originalDriveFileId' }, { status: 400 });
      }
      if (await GoogleDriveAdapter.isConfiguredForStudio(auth.studioId)) {
        await GoogleDriveAdapter.getFileMetadata(originalDriveFileId, auth.studioId);
      }
    }

    const event = await resolveTargetEvent(rawEventId, auth.studioId);
    const fileBuffer = Buffer.from(await file.arrayBuffer());
    const originalFilename = originalFilenameOverride || file.name || `VWL_${Date.now()}.jpg`;

    const result = await processAndIngestPhoto({
      studioId: auth.studioId,
      eventId: event.id,
      filename: originalFilename,
      buffer: fileBuffer,
      source,
      sourceDevice,
      originalSha256: originalSha256 || undefined,
      originalFileSize: originalFileSizeRaw > 0 ? originalFileSizeRaw : undefined,
      originalWidth: originalWidthRaw > 0 ? originalWidthRaw : undefined,
      originalHeight: originalHeightRaw > 0 ? originalHeightRaw : undefined,
      originalDriveFileId: originalDriveFileId || undefined,
      originalSafeFilename: originalSafeFilename || undefined,
    });

    return NextResponse.json({
      success: true,
      message: result.duplicate ? 'Photo already exists (duplicate skipped)' : 'Photo ingested',
      duplicate: result.duplicate,
      photoId: result.photo.id,
      photo: result.photo,
      eventId: result.eventId,
      eventTitle: result.eventTitle,
    });
  } catch (err: any) {
    if (err instanceof EventNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    console.error('Ingestion pipeline error:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to ingest photograph' },
      { status: 500 }
    );
  }
}
