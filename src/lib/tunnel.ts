import os from 'os';
import fs from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';
import { getUploaderDataDir } from './paths';

export interface HostConfig {
  activeUrl: string;
  mode: 'CLOUDFLARE_TUNNEL' | 'LOCAL_WIFI' | 'VERCEL_CLOUD' | 'CUSTOM';
  lanIp: string;
  port: number;
  lastUpdated: string;
}

function getConfigPath(): string {
  return path.join(getUploaderDataDir(), 'active-host.json');
}

function getAllowedHosts(): Set<string> {
  const raw = (process.env.ALLOWED_PUBLIC_HOSTS || '').trim();
  const allowed = new Set<string>();
  if (raw) {
    for (const h of raw.split(',')) {
      const clean = h.trim().toLowerCase();
      if (clean) allowed.add(clean);
    }
  }
  return allowed;
}

export function validatePublicOrLanUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl.trim());
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('URL protocol must be http: or https:');
  }
  return parsed.toString().replace(/\/$/, '');
}

/**
 * Detects the local Wi-Fi / Ethernet IPv4 address of this machine.
 */
export function getLocalIPv4(): string {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    const netList = interfaces[name];
    if (!netList) continue;
    for (const net of netList) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1';
}

/**
 * Returns trusted host and guest QR base URL configuration.
 * Prevents Host/X-Forwarded-Host header poisoning by requiring allowlist or explicit config.
 */
export function getHostConfig(req?: NextRequest): HostConfig {
  const lanIp = getLocalIPv4();
  const defaultPort = Number(process.env.PORT || 3000);

  // 1. Explicit production domain env var
  const productionDomain = (process.env.PRODUCTION_PUBLIC_DOMAIN || process.env.NEXT_PUBLIC_APP_URL || '').trim();
  if (
    productionDomain &&
    productionDomain.startsWith('https://') &&
    !productionDomain.includes('localhost') &&
    !productionDomain.includes('trycloudflare.com')
  ) {
    return {
      activeUrl: productionDomain.replace(/\/$/, ''),
      mode: 'CUSTOM',
      lanIp,
      port: defaultPort,
      lastUpdated: new Date().toISOString(),
    };
  }

  // 2. Vercel deployment domain
  if (process.env.VERCEL_URL) {
    return {
      activeUrl: `https://${process.env.VERCEL_URL}`,
      mode: 'VERCEL_CLOUD',
      lanIp,
      port: 443,
      lastUpdated: new Date().toISOString(),
    };
  }

  // 3. Trusted forwarded host ONLY when explicitly allowlisted
  if (req) {
    const allowedHosts = getAllowedHosts();
    const rawHost = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').split(',')[0].trim();
    const hostWithoutPort = rawHost.split(':')[0].toLowerCase();
    if (rawHost && allowedHosts.has(hostWithoutPort)) {
      const proto = req.headers.get('x-forwarded-proto') === 'https' ? 'https' : 'http';
      return {
        activeUrl: `${proto}://${rawHost}`,
        mode: 'CUSTOM',
        lanIp,
        port: defaultPort,
        lastUpdated: new Date().toISOString(),
      };
    }
  }

  // 4. Saved host config written by authenticated admin or local launcher
  const configPath = getConfigPath();
  if (fs.existsSync(configPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (data.activeUrl && typeof data.activeUrl === 'string') {
        const clean = validatePublicOrLanUrl(data.activeUrl);
        return {
          activeUrl: clean,
          mode: data.mode || 'LOCAL_WIFI',
          lanIp,
          port: defaultPort,
          lastUpdated: data.lastUpdated || new Date().toISOString(),
        };
      }
    } catch {
      // Ignore malformed file
    }
  }

  // 5. Fallback: Local Wi-Fi LAN or localhost
  const hostTarget = lanIp && lanIp !== '127.0.0.1' ? lanIp : 'localhost';
  return {
    activeUrl: `http://${hostTarget}:${defaultPort}`,
    mode: 'LOCAL_WIFI',
    lanIp,
    port: defaultPort,
    lastUpdated: new Date().toISOString(),
  };
}

export function saveHostConfig(url: string, mode: HostConfig['mode']): HostConfig {
  const lanIp = getLocalIPv4();
  const cleanUrl = validatePublicOrLanUrl(url);

  const payload: HostConfig = {
    activeUrl: cleanUrl,
    mode,
    lanIp,
    port: Number(process.env.PORT || 3000),
    lastUpdated: new Date().toISOString(),
  };

  const configPath = getConfigPath();
  const dir = path.dirname(configPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  fs.writeFileSync(configPath, JSON.stringify(payload, null, 2), 'utf8');
  return payload;
}

export function getActiveGuestBaseUrl(req?: NextRequest): string {
  return getHostConfig(req).activeUrl;
}
