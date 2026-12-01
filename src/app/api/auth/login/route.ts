import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import {
  COOKIE_NAME,
  LEGACY_COOKIE_NAME,
  signAdminToken,
  verifyPassword,
  writeAuditLog,
} from '@/lib/auth';
import { checkRateLimit, getClientIp, isRateLimited, resetRateLimit } from '@/lib/rate-limit';
import { writeDiagnosticLog } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rateKey = `login-fail:${ip}`;
  const limitStatus = isRateLimited(rateKey, 15, 15 * 60 * 1000);
  if (limitStatus.limited) {
    return NextResponse.json(
      { error: `Too many failed login attempts. Try again in ${limitStatus.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }

    const user = await prisma.adminUser.findUnique({
      where: { email },
    });

    let valid = false;
    let payload: {
      userId: string;
      studioId: string;
      email: string;
      role: 'OWNER' | 'ADMIN' | 'EDITOR';
      name: string;
    } | null = null;

    if (user) {
      valid = await verifyPassword(password, user.passwordHash);
      if (valid) {
        payload = {
          userId: user.id,
          studioId: user.studioId || 'studio_default',
          email: user.email,
          role: (user.role as any) || 'OWNER',
          name: user.name,
        };
      }
    } else if (
      process.env.ADMIN_EMAIL &&
      process.env.ADMIN_PASSWORD_HASH &&
      email === process.env.ADMIN_EMAIL.trim().toLowerCase()
    ) {
      valid = await verifyPassword(password, process.env.ADMIN_PASSWORD_HASH);
      if (valid) {
        const defaultStudio = await prisma.studio.findFirst({ orderBy: { createdAt: 'asc' } });
        payload = {
          userId: 'admin_env',
          studioId: defaultStudio?.id || 'studio_default',
          email,
          role: 'OWNER',
          name: defaultStudio?.name || 'VowLens Studio',
        };
      }
    }

    if (!valid || !payload) {
      checkRateLimit(rateKey, 15, 15 * 60 * 1000);
      writeDiagnosticLog('WARN', 'AUTH', `Failed login attempt for ${email} from ${ip}`);
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    resetRateLimit(rateKey);

    const token = await signAdminToken(payload);
    const isHttps =
      req.nextUrl.protocol === 'https:' ||
      req.headers.get('x-forwarded-proto') === 'https';

    await writeAuditLog({
      studioId: payload.studioId,
      actorEmail: payload.email,
      action: 'AUTH_LOGIN',
      entityType: 'AdminUser',
      entityId: payload.userId,
      ipAddress: ip,
    });
    writeDiagnosticLog('INFO', 'AUTH', `Studio sign-in succeeded for ${payload.email}`, payload.studioId);

    const response = NextResponse.json({
      success: true,
      authenticated: true,
      user: payload,
    });

    response.cookies.set({
      name: COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24,
    });
    response.cookies.set({
      name: LEGACY_COOKIE_NAME,
      value: '',
      httpOnly: true,
      expires: new Date(0),
      path: '/',
    });

    return response;
  } catch (err: any) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Authentication failed.' }, { status: 500 });
  }
}
