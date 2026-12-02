/**
 * SS PHOTOGRAPHY — LIVE 100% FREE PRODUCTION LAUNCHER
 *
 * Runs:
 * 1. Next.js Production Server (Port 3000)
 * 2. Cloudflare Zero-Cost Live HTTPS Tunnel (Official cloudflared)
 * 3. Auto-reconnects on network change
 * 4. Writes live URLs to uploader/active-host.json and LIVE_URL.txt
 */

const { spawn, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const http = require('http');

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = path.resolve(__dirname, '..');
const CLOUDFLARED_PATH = path.join(ROOT_DIR, 'bin', 'cloudflared.exe');
const CONFIG_PATH = path.join(ROOT_DIR, 'uploader', 'active-host.json');
const ACTIVE_EVENT_PATH = path.join(ROOT_DIR, 'uploader', 'active-event.json');
const LIVE_URL_FILE = path.join(ROOT_DIR, 'LIVE_URL.txt');
const ENABLE_WATCHER = process.argv.includes('--watch') || process.env.AUTO_START_WATCHER === 'true';

function loadRootEnv() {
  const env = { ...process.env };
  const envPath = path.join(ROOT_DIR, '.env');
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!env[key]) env[key] = val;
    }
  }
  const dbPath = path.join(ROOT_DIR, 'prisma', 'dev.db').replace(/\\/g, '/');
  if (!env.DATABASE_URL || env.DATABASE_URL === 'file:./dev.db') {
    env.DATABASE_URL = `file:${dbPath}`;
  }
  if (!env.VOWLENS_DATA_DIR) {
    env.VOWLENS_DATA_DIR = ROOT_DIR;
  }
  return env;
}

function copyDirSync(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(s, d);
    } else {
      fs.copyFileSync(s, d);
    }
  }
}

function getActiveEventId() {
  try {
    if (fs.existsSync(ACTIVE_EVENT_PATH)) {
      const data = JSON.parse(fs.readFileSync(ACTIVE_EVENT_PATH, 'utf8'));
      return data.activeEventId || 'reception';
    }
  } catch {}
  return 'reception';
}

function isPortInUse(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/api/branding`, (res) => {
      res.resume();
      resolve(true);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(false);
    });
  });
}

function saveActiveHost(publicUrl) {
  try {
    const cleanUrl = publicUrl.trim().replace(/\/$/, '');
    const dir = path.dirname(CONFIG_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    fs.writeFileSync(
      CONFIG_PATH,
      JSON.stringify(
        {
          activeUrl: cleanUrl,
          mode: 'CLOUDFLARE_TUNNEL',
          port: PORT,
          lastUpdated: new Date().toISOString()
        },
        null,
        2
      ),
      'utf8'
    );

    const eventId = getActiveEventId();
    const liveInfo = [
      '=====================================================================',
      '                 VOWLENS STUDIO — LIVE ONLINE LINKS',
      '=====================================================================',
      `PUBLIC WEBSITE:       ${cleanUrl}`,
      `WEDDING GALLERY:      ${cleanUrl}/event/${eventId}`,
      `ADMIN PORTAL:         ${cleanUrl}/admin`,
      `EVENT QR CODE IMAGE:  ${cleanUrl}/api/events/${eventId}/qr`,
      `LOCAL PORTAL:         http://127.0.0.1:${PORT}/admin`,
      '',
      `LAST UPDATED:         ${new Date().toLocaleString()}`,
      'STATUS:               ACTIVE & RUNNING IN BACKGROUND',
      '====================================================================='
    ].join('\r\n');

    fs.writeFileSync(LIVE_URL_FILE, liveInfo, 'utf8');
  } catch (err) {
    console.error('Failed to update active-host.json:', err.message);
  }
}

async function main() {
  console.log('\n=====================================================================');
  console.log('         VOWLENS STUDIO — LIVE CLOUD & GUEST LAUNCHER');
  console.log('         100% Free Forever | Cloudflare Global Edge HTTPS');
  console.log('=====================================================================\n');

  if (!fs.existsSync(CLOUDFLARED_PATH)) {
    console.error(`cloudflared binary not found at: ${CLOUDFLARED_PATH}`);
    process.exit(1);
  }

  const runtimeEnv = loadRootEnv();
  runtimeEnv.PORT = String(PORT);
  runtimeEnv.HOSTNAME = '0.0.0.0';

  // 1. Ensure Next.js production server is running
  const portActive = await isPortInUse(PORT);
  let nextProcess = null;

  if (portActive) {
    console.log(`✅ VowLens server already active on port ${PORT}.`);
  } else {
    const standaloneServer = path.join(ROOT_DIR, '.next', 'standalone', 'server.js');
    if (fs.existsSync(standaloneServer)) {
      const staticSrc = path.join(ROOT_DIR, '.next', 'static');
      const staticDest = path.join(ROOT_DIR, '.next', 'standalone', '.next', 'static');
      if (fs.existsSync(staticSrc) && !fs.existsSync(staticDest)) {
        copyDirSync(staticSrc, staticDest);
      }
      const publicSrc = path.join(ROOT_DIR, 'public');
      const publicDest = path.join(ROOT_DIR, '.next', 'standalone', 'public');
      if (fs.existsSync(publicSrc) && !fs.existsSync(path.join(publicDest, 'brand'))) {
        copyDirSync(publicSrc, publicDest);
      }
      console.log(`Starting VowLens standalone production server on http://127.0.0.1:${PORT}...`);
      nextProcess = spawn(process.execPath, [standaloneServer], {
        cwd: ROOT_DIR,
        env: runtimeEnv,
        stdio: 'pipe',
      });
    } else {
      console.log(`Starting Next.js production server on http://127.0.0.1:${PORT}...`);
      const nextBin = path.join(ROOT_DIR, 'node_modules', 'next', 'dist', 'bin', 'next');
      nextProcess = spawn(process.execPath, [nextBin, 'start', '-p', PORT.toString()], {
        cwd: ROOT_DIR,
        env: runtimeEnv,
        stdio: 'pipe',
      });
    }

    nextProcess.stdout.on('data', (d) => {
      const out = d.toString();
      if (out.includes('Ready in') || out.includes('started server')) {
        console.log(`✅ VowLens server ready on port ${PORT}`);
      }
    });

    nextProcess.stderr.on('data', (d) => {
      const err = d.toString();
      if (!err.includes('fonts.googleapis.com')) {
        console.error('[Next.js]', err.trim());
      }
    });

    // Actively poll until port is listening and responding
    let bound = false;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 500));
      if (await isPortInUse(PORT)) {
        bound = true;
        break;
      }
    }
    if (bound) {
      console.log(`✅ Confirmed VowLens HTTP server responding on port ${PORT}`);
    }
  }

  // 2. Start Cloudflare Tunnel with Auto-Restart Loop
  function startTunnel() {
    console.log('Connecting to Cloudflare edge network for live HTTPS...');
    const tunnelProcess = spawn(
      CLOUDFLARED_PATH,
      ['tunnel', '--url', `http://127.0.0.1:${PORT}`],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );

    let publicUrlFound = false;
    const urlRegex = /https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com/;

    function handleOutput(data) {
      const text = data.toString();
      const match = text.match(urlRegex);
      if (match && !publicUrlFound) {
        publicUrlFound = true;
        const liveUrl = match[0];
        const eventId = getActiveEventId();

        saveActiveHost(liveUrl);

        console.log('\n=====================================================================');
        console.log('  🎉 YOUR VOWLENS STUDIO WEB APP IS NOW LIVE WORLDWIDE!');
        console.log('=====================================================================\n');
        console.log(`  🌐 PUBLIC HTTPS URL:     ${liveUrl}`);
        console.log(`  📸 WEDDING GALLERY:      ${liveUrl}/event/${eventId}`);
        console.log(`  👑 ADMIN DASHBOARD:      ${liveUrl}/admin`);
        console.log(`  📱 EVENT QR CODE:        ${liveUrl}/api/events/${eventId}/qr`);
        console.log(`\n  ⚡ AI RECOGNITION:       YuNet + Umeyama 5-point + SFace 128D (Active)`);
        console.log(`  📄 SAVED TO FILE:        LIVE_URL.txt`);
        console.log('\n=====================================================================');
        console.log('  Guests can open this link on their phones from anywhere,');
        console.log('  take a selfie, and instantly find their photos.');
        console.log('  Running in background while this PC is on. Press Ctrl+C to stop.\n');
      }
    }

    tunnelProcess.stdout.on('data', handleOutput);
    tunnelProcess.stderr.on('data', handleOutput);

    tunnelProcess.on('close', (code) => {
      console.log(`Cloudflare Tunnel disconnected (code ${code}). Auto-reconnecting in 3s...`);
      publicUrlFound = false;
      setTimeout(startTunnel, 3000);
    });

    return tunnelProcess;
  }

  const tunnel = startTunnel();

  // 3. Optional Camera Tethering Watcher (enable with --watch or AUTO_START_WATCHER=true)
  let uploaderProcess = null;
  if (ENABLE_WATCHER) {
    console.log('Starting automated Camera Tethering Watcher for "tether_inbox"...');
    const uploaderScript = path.join(ROOT_DIR, 'uploader', 'watch-uploader.mjs');
    uploaderProcess = spawn(process.execPath, [uploaderScript], {
      cwd: ROOT_DIR,
      env: runtimeEnv,
      stdio: 'pipe',
    });

    uploaderProcess.stdout.on('data', (d) => {
      const text = d.toString().trim();
      if (text) console.log(`[Camera Ingestion] ${text}`);
    });

    uploaderProcess.stderr.on('data', (d) => {
      const text = d.toString().trim();
      if (text && !text.includes('ExperimentalWarning')) {
        console.error(`[Camera Ingestion] ${text}`);
      }
    });
  }

  process.on('SIGINT', () => {
    console.log('\nShutting down live server, tunnel, and camera watcher...');
    try { tunnel.kill(); } catch {}
    if (uploaderProcess) {
      try { uploaderProcess.kill(); } catch {}
    }
    if (nextProcess) {
      try { nextProcess.kill(); } catch {}
    }
    process.exit(0);
  });
}

main().catch(console.error);
