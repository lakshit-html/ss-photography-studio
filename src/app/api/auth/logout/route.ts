import { NextResponse } from 'next/server';
import { COOKIE_NAME, GUEST_COOKIE_NAME, LEGACY_COOKIE_NAME } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST() {
  const response = NextResponse.json({ success: true });
  for (const name of [COOKIE_NAME, LEGACY_COOKIE_NAME, GUEST_COOKIE_NAME]) {
    response.cookies.set({
      name,
      value: '',
      httpOnly: true,
      expires: new Date(0),
      path: '/',
    });
  }
  return response;
}
