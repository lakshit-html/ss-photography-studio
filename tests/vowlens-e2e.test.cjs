const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const http = require('http');
const { spawn, execFileSync } = require('child_process');

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 4321;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

function waitForReady(baseUrl, timeoutMs = 25000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      if (Date.now() - start > timeoutMs) {
        return reject(new Error('Test server timed out'));
      }
      http
        .get(`${baseUrl}/api/branding`, (res) => {
          res.resume();
          if (res.statusCode && res.statusCode < 500) resolve();
          else setTimeout(check, 200);
        })
        .on('error', () => setTimeout(check, 200));
    };
    check();
  });
}

function extractCookies(res) {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return raw.map((c) => c.split(';')[0]).join('; ');
}

async function run() {
  console.log('Running VowLens isolated end-to-end HTTP integration test...');
  const root = path.resolve(__dirname, '..');
  const standaloneServer = path.join(root, '.next', 'standalone', 'server.js');
  if (!fs.existsSync(standaloneServer)) {
    throw new Error('Standalone build missing. Run "npm run build" before running E2E test.');
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vowlens-e2e-'));
  const dbPath = path.join(tmpDir, 'e2e.db');
  const privateDir = path.join(tmpDir, 'storage', 'events');
  const publicDir = path.join(tmpDir, 'public', 'uploads');
  fs.mkdirSync(privateDir, { recursive: true });
  fs.mkdirSync(publicDir, { recursive: true });

  const prismaBin = path.join(root, 'node_modules', 'prisma', 'build', 'index.js');
  execFileSync(
    process.execPath,
    [prismaBin, 'db', 'push', '--skip-generate', '--schema', path.join(root, 'prisma', 'schema.prisma')],
    {
      cwd: root,
      env: { ...process.env, DATABASE_URL: `file:${dbPath}` },
      stdio: 'pipe',
    }
  );

  // Copy static assets for standalone if needed
  const port = await findFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, [standaloneServer], {
    cwd: path.join(root, '.next', 'standalone'),
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      HOSTNAME: '127.0.0.1',
      VOWLENS_DATA_DIR: tmpDir,
      DATABASE_URL: `file:${dbPath}`,
      STORAGE_PRIVATE_DIR: privateDir,
      STORAGE_PUBLIC_DIR: publicDir,
      VOWLENS_MODELS_DIR: path.join(root, 'models'),
      STORAGE_PROVIDER: 'local',
      APP_URL: baseUrl,
      NEXT_PUBLIC_APP_URL: baseUrl,
    },
    stdio: 'ignore',
  });

  try {
    await waitForReady(baseUrl);
    console.log('  [1/8] Standalone server ready');

    // 1. Unauthenticated endpoints blocked
    const unauthEvents = await fetch(`${baseUrl}/api/events`);
    assert.strictEqual(unauthEvents.status, 401, 'GET /api/events must require studio auth');

    const invalidDrive = await fetch(`${baseUrl}/api/photos/gdrive/bad!id`);
    assert.strictEqual(invalidDrive.status, 400, 'Malformed Drive fileId must return 400');

    const unauthDrive = await fetch(`${baseUrl}/api/photos/gdrive/1AbCdEfGhIjKlMnOpQrStUv`);
    assert.strictEqual(unauthDrive.status, 404, 'Unowned/untracked Drive fileId must return 404');
    console.log('  [2/8] Unauthenticated/IDOR checks passed');

    // 2. Register Studio A & Studio B
    const regA = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studioName: 'Alpha Weddings',
        ownerName: 'Alice',
        email: 'alice@alpha.test',
        password: 'StrongPassword#123',
      }),
    });
    assert.strictEqual(regA.status, 201, 'Studio A registration should succeed');
    const cookieA = extractCookies(regA);
    assert(cookieA.includes('vowlens_session='), 'Session cookie must be issued');

    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studioName: 'Beta Cinema',
        ownerName: 'Bob',
        email: 'bob@beta.test',
        password: 'StrongPassword#456',
      }),
    });
    assert.strictEqual(regB.status, 201, 'Studio B registration should succeed');
    const cookieB = extractCookies(regB);

    // 2b. Sign in with newly created Studio A credentials & verify /api/auth/me and /admin SSR
    const loginA = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alice@alpha.test', password: 'StrongPassword#123' }),
    });
    assert.strictEqual(loginA.status, 200, 'Login with registered credentials must succeed');
    const loginCookieA = extractCookies(loginA);
    assert(loginCookieA.includes('vowlens_session='), 'Login must issue vowlens_session cookie');

    const meA = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: loginCookieA } });
    assert.strictEqual(meA.status, 200, '/api/auth/me must return 200 after login');
    const meJson = await meA.json();
    assert.strictEqual(meJson.authenticated, true, '/api/auth/me must confirm authenticated=true');

    const adminPageRes = await fetch(`${baseUrl}/admin`, { headers: { Cookie: loginCookieA }, redirect: 'manual' });
    assert.strictEqual(adminPageRes.status, 200, 'GET /admin with session cookie must render 200 without redirect loop');
    console.log('  [3/8] Multi-studio registration & sign-in verified');

    // 3. Studio A creates an event
    const createEv = await fetch(`${baseUrl}/api/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        title: 'Meera & Kabir Reception',
        eventType: 'RECEPTION',
        eventDate: '2026-12-10',
        location: 'Jaipur',
      }),
    });
    assert.strictEqual(createEv.status, 201, 'Studio A should create event');
    const evA = await createEv.json();

    // 4. Multi-studio isolation: Studio B cannot view/modify/delete Studio A event
    const eventsB = await (await fetch(`${baseUrl}/api/events`, { headers: { Cookie: cookieB } })).json();
    assert(!eventsB.some((e) => e.id === evA.id), 'Studio B must never see Studio A events');

    const updateAsB = await fetch(`${baseUrl}/api/events/${evA.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: JSON.stringify({ title: 'Hijacked' }),
    });
    assert.strictEqual(updateAsB.status, 404, 'Studio B must not modify Studio A event');
    console.log('  [4/8] Cross-studio isolation passed');

    // 4b. Configure auto-sync mirror folder & verify Google OAuth loopback redirect URL generation
    const mirrorRoot = path.join(tmpDir, 'gdrive-sync-mirror');
    const syncCfgRes = await fetch(`${baseUrl}/api/drive`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ action: 'SET_SYNC_FOLDER', syncFolderDir: mirrorRoot }),
    });
    assert.strictEqual(syncCfgRes.status, 200, 'Setting auto-sync folder should succeed');

    const oauthStartRes = await fetch(`${baseUrl}/api/drive`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        action: 'START_OAUTH',
        clientId: 'e2e-test-client.apps.googleusercontent.com',
        returnTo: '/admin/storage',
        isDesktop: false,
      }),
    });
    assert.strictEqual(oauthStartRes.status, 200, 'START_OAUTH should return Google auth URL');
    const oauthStartData = await oauthStartRes.json();
    assert(oauthStartData.authUrl.includes('code_challenge_method=S256'), 'OAuth URL must enforce PKCE S256');
    assert(
      oauthStartData.redirectUri === 'http://localhost:8085/oauth2callback' ||
        oauthStartData.redirectUri === `${baseUrl}/api/drive/callback`,
      `Unexpected OAuth redirectUri: ${oauthStartData.redirectUri}`
    );
    if (oauthStartData.redirectUri === 'http://localhost:8085/oauth2callback') {
      const badCbRes = await fetch('http://localhost:8085/oauth2callback?state=invalid_state&error=access_denied', {
        redirect: 'manual',
      });
      assert([302, 400].includes(badCbRes.status), 'Loopback relay must reject invalid state safely');
    }

    // 5. Studio A ingests portrait fixture
    const imgBuf = fs.readFileSync(path.join(root, 'tests', 'fixtures', 'person1_a.jpg'));
    const uploadFd = new FormData();
    uploadFd.append('eventId', evA.id);
    uploadFd.append('file', new Blob([imgBuf], { type: 'image/jpeg' }), 'person1_a.jpg');
    const uploadRes = await fetch(`${baseUrl}/api/upload/ingest`, {
      method: 'POST',
      headers: { Cookie: cookieA },
      body: uploadFd,
    });
    assert(uploadRes.ok, `Portrait upload should succeed (got ${uploadRes.status})`);
    const uploaded = await uploadRes.json();
    assert((uploaded.photo?.faceCount ?? uploaded.faceCount ?? 0) >= 1, 'Portrait must index at least 1 face');
    const mirroredEntries = fs.readdirSync(mirrorRoot, { recursive: true });
    assert(mirroredEntries.some((p) => String(p).includes('person1_a.jpg')), 'Photo must auto-mirror into sync folder');
    console.log('  [5/8] Portrait ingestion, face indexing & sync-folder mirroring passed');

    // 6. Guest selfie search requires privacy consent, rejects no-face scenery, rejects non-matching person2, and matches person1_a
    const selfieBuf = fs.readFileSync(path.join(root, 'tests', 'fixtures', 'person1_a.jpg'));
    const noConsentFd = new FormData();
    noConsentFd.append('eventId', evA.slug);
    noConsentFd.append('consentAccepted', 'false');
    noConsentFd.append('selfie', new Blob([selfieBuf], { type: 'image/jpeg' }), 'selfie.jpg');
    const noConsentRes = await fetch(`${baseUrl}/api/face/match`, { method: 'POST', body: noConsentFd });
    assert.strictEqual(noConsentRes.status, 400, 'Search without privacy consent must be rejected');

    const sceneryBuf = fs.readFileSync(path.join(root, 'tests', 'fixtures', 'scenery_noface.jpg'));
    const noFaceFd = new FormData();
    noFaceFd.append('eventId', evA.slug);
    noFaceFd.append('consentAccepted', 'true');
    noFaceFd.append('selfie', new Blob([sceneryBuf], { type: 'image/jpeg' }), 'scenery.jpg');
    const noFaceRes = await fetch(`${baseUrl}/api/face/match`, { method: 'POST', body: noFaceFd });
    assert.strictEqual(noFaceRes.status, 422, 'Selfie with no face must return 422');

    const person2Buf = fs.readFileSync(path.join(root, 'tests', 'fixtures', 'person2.jpg'));
    const nonMatchFd = new FormData();
    nonMatchFd.append('eventId', evA.slug);
    nonMatchFd.append('consentAccepted', 'true');
    nonMatchFd.append('selfie', new Blob([person2Buf], { type: 'image/jpeg' }), 'person2.jpg');
    const nonMatchRes = await fetch(`${baseUrl}/api/face/match`, { method: 'POST', body: nonMatchFd });
    assert.strictEqual(nonMatchRes.status, 200);
    const nonMatchJson = await nonMatchRes.json();
    assert.strictEqual(nonMatchJson.foundCount, 0, 'Different person selfie must not false-match');

    const matchFd = new FormData();
    matchFd.append('eventId', evA.slug);
    matchFd.append('consentAccepted', 'true');
    matchFd.append('selfie', new Blob([selfieBuf], { type: 'image/jpeg' }), 'selfie.jpg');
    const matchRes = await fetch(`${baseUrl}/api/face/match`, { method: 'POST', body: matchFd });
    assert.strictEqual(matchRes.status, 200, 'Guest selfie search should succeed');
    const matchJson = await matchRes.json();
    assert(matchJson.foundCount >= 1, 'Selfie should match ingested portrait');
    const guestCookie = extractCookies(matchRes);
    assert(guestCookie.includes('vowlens_guest_session='), 'Guest session cookie should be set');
    console.log('  [6/8] Guest selfie consent, 422 no-face, negative match & positive match passed');

    // 7. Guest can download matched original with guest cookie, blocked without cookie
    const origUrl = matchJson.matches[0].originalUrl;
    const unauthOrig = await fetch(`${baseUrl}${origUrl}`);
    assert([401, 403].includes(unauthOrig.status), `Original photo without session cookie must be blocked (got ${unauthOrig.status})`);

    const authOrig = await fetch(`${baseUrl}${origUrl}`, { headers: { Cookie: guestCookie } });
    assert.strictEqual(authOrig.status, 200, 'Original photo with matched guest cookie must stream');
    console.log('  [7/8] Guest original download gating passed');

    // 8. Backup create & SHA-256 verify
    const bkpCreate = await fetch(`${baseUrl}/api/backups`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ action: 'CREATE', label: 'e2e' }),
    });
    assert.strictEqual(bkpCreate.status, 200, 'Studio backup creation should succeed');
    const bkpData = await bkpCreate.json();

    const bkpVerify = await fetch(`${baseUrl}/api/backups`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ action: 'VERIFY', filename: bkpData.backup.filename }),
    });
    const verifyJson = await bkpVerify.json();
    assert.strictEqual(verifyJson.valid, true, 'Created backup must verify cleanly');
    console.log('  [8/8] Studio backup create & verify passed');

    console.log('✅ VowLens isolated E2E HTTP integration test passed');
  } finally {
    try { server.kill('SIGTERM'); } catch {}
    await new Promise((r) => setTimeout(r, 400));
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ E2E integration test failed:', err);
    process.exit(1);
  });
