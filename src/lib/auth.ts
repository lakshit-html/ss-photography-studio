import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import prisma from './prisma';
import {
  getEffectiveIngestKey,
  getJwtSecretBytes,
  hashApiKey,
  timingSafeCompare,
} from './runtime-secrets';

export const COOKIE_NAME = 'vowlens_session';
export const LEGACY_COOKIE_NAME = 'ss_admin_token';
export const GUEST_COOKIE_NAME = 'vowlens_guest_session';

export interface AdminPayload {
  userId: string;
  studioId: string;
  email: string;
  role: 'OWNER' | 'ADMIN' | 'EDITOR';
  name: string;
}

export interface GuestSessionPayload {
  eventId: string;
  studioId: string;
  photoIds: string[];
  consentAccepted: boolean;
}

export async function hashPassword(plain: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(plain, salt);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  if (!plain || !hash) return false;
  return bcrypt.compare(plain, hash);
}

export async function signAdminToken(payload: AdminPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('24h')
    .sign(getJwtSecretBytes());
}

export async function verifyAdminToken(token: string): Promise<AdminPayload | null> {
  if (!token || token.length < 16) return null;
  try {
    const verified = await jwtVerify(token, getJwtSecretBytes(), {
      algorithms: ['HS256'],
    });
    const p = verified.payload as Partial<AdminPayload>;
    if (
      !p ||
      typeof p.userId !== 'string' ||
      typeof p.studioId !== 'string' ||
      typeof p.email !== 'string' ||
      !['OWNER', 'ADMIN', 'EDITOR'].includes(String(p.role))
    ) {
      return null;
    }
    return {
      userId: p.userId,
      studioId: p.studioId,
      email: p.email,
      role: p.role as AdminPayload['role'],
      name: typeof p.name === 'string' ? p.name : p.email,
    };
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<AdminPayload | null> {
  try {
    const cookieStore = cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) return null;
    return verifyAdminToken(token);
  } catch {
    return null;
  }
}

export async function requireAdminFromRequest(req: NextRequest): Promise<AdminPayload | null> {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  if (token) {
    const verified = await verifyAdminToken(token);
    if (verified) return verified;
  }
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    return verifyAdminToken(bearer);
  }
  return null;
}

/**
 * Resolves studio authentication either via admin JWT cookie OR a verified camera ingest API key.
 * Returns studioId + actor metadata, or null if unauthorized.
 */
export async function requireStudioOrIngestAuth(
  req: NextRequest
): Promise<{ studioId: string; actorEmail: string; viaIngestKey: boolean } | null> {
  const admin = await requireAdminFromRequest(req);
  if (admin) {
    return { studioId: admin.studioId, actorEmail: admin.email, viaIngestKey: false };
  }

  const providedKey = (req.headers.get('x-camera-ingest-key') || '').trim();
  if (!providedKey) return null;

  // 1. Check per-studio hashed ingest key in DB
  const hashed = hashApiKey(providedKey);
  const matchedStudio = await prisma.studio.findFirst({
    where: { ingestApiKeyHash: hashed },
    select: { id: true, email: true },
  });
  if (matchedStudio) {
    return { studioId: matchedStudio.id, actorEmail: matchedStudio.email, viaIngestKey: true };
  }

  // 2. Check configured env / local installation ingest key for default studio
  const effectiveKey = getEffectiveIngestKey();
  if (effectiveKey && timingSafeCompare(providedKey, effectiveKey)) {
    const defaultStudio = await prisma.studio.findFirst({
      orderBy: { createdAt: 'asc' },
      select: { id: true, email: true },
    });
    if (defaultStudio) {
      return { studioId: defaultStudio.id, actorEmail: defaultStudio.email, viaIngestKey: true };
    }
  }

  return null;
}

export async function signGuestSessionToken(payload: GuestSessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('6h')
    .sign(getJwtSecretBytes());
}

export async function verifyGuestSessionToken(token: string): Promise<GuestSessionPayload | null> {
  if (!token) return null;
  try {
    const verified = await jwtVerify(token, getJwtSecretBytes(), {
      algorithms: ['HS256'],
    });
    const p = verified.payload as Partial<GuestSessionPayload>;
    if (!p || typeof p.eventId !== 'string' || typeof p.studioId !== 'string' || !Array.isArray(p.photoIds)) {
      return null;
    }
    return {
      eventId: p.eventId,
      studioId: p.studioId,
      photoIds: p.photoIds.filter((x): x is string => typeof x === 'string'),
      consentAccepted: !!p.consentAccepted,
    };
  } catch {
    return null;
  }
}

export async function getGuestSessionFromRequest(req: NextRequest): Promise<GuestSessionPayload | null> {
  const token = req.cookies.get(GUEST_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyGuestSessionToken(token);
}

export async function writeAuditLog(params: {
  studioId: string;
  actorEmail?: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  details?: string;
  ipAddress?: string;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        studioId: params.studioId,
        actorEmail: params.actorEmail || null,
        action: params.action,
        entityType: params.entityType || null,
        entityId: params.entityId || null,
        details: params.details ? params.details.slice(0, 500) : null,
        ipAddress: params.ipAddress || null,
      },
    });
  } catch {
    // Non-fatal telemetry write
  }
}
