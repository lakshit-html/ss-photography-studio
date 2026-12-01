import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { writeDiagnosticLog } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`enquiry:${ip}`, 10, 60 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${rl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const email = typeof body?.email === 'string' ? body.email.trim().slice(0, 160) : '';
    const phone = typeof body?.phone === 'string' ? body.phone.trim().slice(0, 40) : '';
    const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 2000) : '';

    if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Valid name and email are required.' }, { status: 400 });
    }

    writeDiagnosticLog('INFO', 'ENQUIRY', `Demo/license inquiry recorded from ${name} (${email}, phone: ${phone || 'none'})`);

    return NextResponse.json({
      success: true,
      message: 'Your inquiry has been received.',
      detailsLength: message.length,
    });
  } catch {
    return NextResponse.json({ error: 'Failed to record inquiry' }, { status: 500 });
  }
}
