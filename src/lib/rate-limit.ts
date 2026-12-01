import { NextRequest } from 'next/server';

interface Bucket {
  timestamps: number[];
}

const buckets = new Map<string, Bucket>();

let lastPrune = Date.now();
function pruneOld(now: number, maxWindowMs: number) {
  if (now - lastPrune < 60_000) return;
  lastPrune = now;
  for (const [k, b] of Array.from(buckets.entries())) {
    const filtered = b.timestamps.filter((t: number) => now - t < maxWindowMs);
    if (filtered.length === 0) buckets.delete(k);
    else b.timestamps = filtered;
  }
}

export function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return '127.0.0.1';
}

export function isRateLimited(
  key: string,
  maxRequests: number,
  windowMs: number
): { limited: boolean; retryAfterSec: number } {
  const now = Date.now();
  pruneOld(now, windowMs);
  const bucket = buckets.get(key);
  if (!bucket) return { limited: false, retryAfterSec: 0 };
  const active = bucket.timestamps.filter((t: number) => now - t < windowMs);
  bucket.timestamps = active;
  if (active.length >= maxRequests) {
    const oldest = active[0] || now;
    return {
      limited: true,
      retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000)),
    };
  }
  return { limited: false, retryAfterSec: 0 };
}

export function resetRateLimit(key: string): void {
  buckets.delete(key);
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  pruneOld(now, windowMs);

  const bucket = buckets.get(key) || { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t: number) => now - t < windowMs);

  if (bucket.timestamps.length >= maxRequests) {
    const oldest = bucket.timestamps[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    buckets.set(key, bucket);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  bucket.timestamps.push(now);
  buckets.set(key, bucket);
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - bucket.timestamps.length),
    retryAfterSec: 0,
  };
}
