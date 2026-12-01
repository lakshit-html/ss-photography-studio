import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import { requireStudioOrIngestAuth } from '@/lib/auth';
import { processingController } from '@/lib/processing-engine';

export const dynamic = 'force-dynamic';

interface UploaderState {
  isRunning: boolean;
  lastHeartbeat: string;
  activeEventId: string;
  activeEventTitle: string;
  tetherDir: string;
  detectedCount: number;
  uploadedCount: number;
  pendingCount: number;
  failedCount: number;
  lastUploadedFile: string | null;
  lastUploadedAt: string | null;
  recentLogs: string[];
}

const studioStates = new Map<string, UploaderState>();

function defaultState(studioId: string): UploaderState {
  return {
    isRunning: false,
    lastHeartbeat: new Date(0).toISOString(),
    activeEventId: '',
    activeEventTitle: '',
    tetherDir: path.resolve(process.cwd(), 'tether_inbox'),
    detectedCount: 0,
    uploadedCount: 0,
    pendingCount: 0,
    failedCount: 0,
    lastUploadedFile: null,
    lastUploadedAt: null,
    recentLogs: ['Camera monitor standing by.'],
  };
}

export async function GET(req: NextRequest) {
  const auth = await requireStudioOrIngestAuth(req);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const state = studioStates.get(auth.studioId) || defaultState(auth.studioId);
  const watchStatus = processingController.getWatchStatus(auth.studioId);
  const lastTime = new Date(state.lastHeartbeat).getTime();
  const isDaemonAlive = Date.now() - lastTime < 15_000;

  return NextResponse.json({
    ...state,
    isRunning: isDaemonAlive || (watchStatus.watching && !watchStatus.paused),
    inAppWatcher: watchStatus,
  });
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireStudioOrIngestAuth(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const prev = studioStates.get(auth.studioId) || defaultState(auth.studioId);

    const updated: UploaderState = {
      isRunning: true,
      lastHeartbeat: new Date().toISOString(),
      activeEventId: typeof body.activeEventId === 'string' ? body.activeEventId : prev.activeEventId,
      activeEventTitle: typeof body.activeEventTitle === 'string' ? body.activeEventTitle : prev.activeEventTitle,
      tetherDir: typeof body.tetherDir === 'string' ? body.tetherDir : prev.tetherDir,
      detectedCount: Number(body.detectedCount ?? prev.detectedCount) || 0,
      uploadedCount: Number(body.uploadedCount ?? prev.uploadedCount) || 0,
      pendingCount: Number(body.pendingCount ?? prev.pendingCount) || 0,
      failedCount: Number(body.failedCount ?? prev.failedCount) || 0,
      lastUploadedFile: typeof body.lastUploadedFile === 'string' ? body.lastUploadedFile : prev.lastUploadedFile,
      lastUploadedAt: typeof body.lastUploadedAt === 'string' ? body.lastUploadedAt : prev.lastUploadedAt,
      recentLogs: Array.isArray(body.recentLogs)
        ? body.recentLogs.filter((l: any) => typeof l === 'string').slice(-15)
        : prev.recentLogs,
    };

    studioStates.set(auth.studioId, updated);
    return NextResponse.json({ success: true, acknowledged: true });
  } catch (err: any) {
    return NextResponse.json({ error: 'Failed to update uploader status' }, { status: 500 });
  }
}
