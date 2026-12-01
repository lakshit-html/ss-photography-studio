import { NextRequest, NextResponse } from 'next/server';
import { getHostConfig, saveHostConfig, getLocalIPv4 } from '@/lib/tunnel';
import { requireAdminFromRequest, writeAuditLog } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const admin = await requireAdminFromRequest(req);
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const config = getHostConfig(req);
    return NextResponse.json({
      ...config,
      detectedLanIp: getLocalIPv4(),
    });
  } catch (err: any) {
    return NextResponse.json({ error: 'Failed to read host configuration' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdminFromRequest(req);
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized: Admin authentication required' }, { status: 401 });
    }

    const { activeUrl, mode = 'CUSTOM' } = await req.json();

    if (!activeUrl || typeof activeUrl !== 'string') {
      return NextResponse.json({ error: 'Valid active URL is required' }, { status: 400 });
    }

    const validMode = ['CLOUDFLARE_TUNNEL', 'LOCAL_WIFI', 'VERCEL_CLOUD', 'CUSTOM'].includes(mode)
      ? mode
      : 'CUSTOM';

    const updated = saveHostConfig(activeUrl, validMode);
    await writeAuditLog({
      studioId: admin.studioId,
      actorEmail: admin.email,
      action: 'HOST_URL_UPDATED',
      details: updated.activeUrl,
    });

    return NextResponse.json({
      success: true,
      config: updated,
      message: `Active guest host updated to: ${updated.activeUrl}.`,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Invalid host URL' }, { status: 400 });
  }
}
