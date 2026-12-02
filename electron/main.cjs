const { app, BrowserWindow, ipcMain, dialog, shell, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const net = require('net');
const http = require('http');
const { spawn } = require('child_process');

app.setName('VowLens Studio');
if (process.env.VOWLENS_DATA_DIR) {
  app.setPath('userData', process.env.VOWLENS_DATA_DIR);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
  process.exit(0);
}

let mainWindow = null;
let splashWindow = null;
let serverProcess = null;
let serverOrigin = 'http://127.0.0.1:3000';
let isQuitting = false;

function getWindowStatePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function loadWindowState() {
  const defaults = { width: 1320, height: 840, isMaximized: false };
  try {
    const raw = fs.readFileSync(getWindowStatePath(), 'utf8');
    const parsed = JSON.parse(raw);
    const width = Math.max(1024, Math.min(3840, Number(parsed.width) || defaults.width));
    const height = Math.max(680, Math.min(2160, Number(parsed.height) || defaults.height));
    const state = {
      width,
      height,
      x: typeof parsed.x === 'number' ? parsed.x : undefined,
      y: typeof parsed.y === 'number' ? parsed.y : undefined,
      isMaximized: !!parsed.isMaximized,
    };

    if (state.x !== undefined && state.y !== undefined) {
      const displays = screen.getAllDisplays();
      const visible = displays.some((d) => {
        const b = d.workArea;
        return state.x >= b.x - 100 && state.x < b.x + b.width - 100 && state.y >= b.y - 50 && state.y < b.y + b.height - 50;
      });
      if (!visible) {
        delete state.x;
        delete state.y;
      }
    }
    return state;
  } catch {
    return defaults;
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const isMaximized = win.isMaximized();
    const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
    fs.writeFileSync(
      getWindowStatePath(),
      JSON.stringify({
        width: bounds.width,
        height: bounds.height,
        x: bounds.x,
        y: bounds.y,
        isMaximized,
      }),
      'utf8'
    );
  } catch {
    // ignore window state write errors
  }
}

function findFreePort(preferredPort = 3000) {
  return new Promise((resolve, reject) => {
    const tryListen = (port) => {
      const srv = net.createServer();
      srv.unref();
      srv.once('error', (err) => {
        if (port !== 0 && err && (err.code === 'EADDRINUSE' || err.code === 'EACCES')) {
          tryListen(0);
        } else {
          reject(err);
        }
      });
      srv.listen(port, '127.0.0.1', () => {
        const addr = srv.address();
        const chosen = typeof addr === 'object' && addr ? addr.port : 3456;
        srv.close(() => resolve(chosen));
      });
    };
    tryListen(preferredPort);
  });
}

function waitForServer(url, timeoutMs = 35000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const poll = () => {
      if (Date.now() - start > timeoutMs) {
        reject(new Error('VowLens local studio server did not respond in time.'));
        return;
      }
      const req = http.get(`${url}/api/branding`, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode < 500) {
          resolve();
        } else {
          setTimeout(poll, 250);
        }
      });
      req.on('error', () => setTimeout(poll, 250));
      req.setTimeout(1500, () => {
        req.destroy();
        setTimeout(poll, 250);
      });
    };
    poll();
  });
}

function getAppBundleRoot() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'app');
  }
  const staged = path.resolve(__dirname, '..', 'build', 'electron-app');
  if (fs.existsSync(path.join(staged, 'server.js'))) {
    return staged;
  }
  return path.resolve(__dirname, '..');
}

function getIconPath() {
  const candidates = [
    path.join(process.resourcesPath || '', 'icon.ico'),
    path.resolve(__dirname, '..', 'build', 'icon.ico'),
    path.resolve(__dirname, '..', 'public', 'favicon.ico'),
  ];
  return candidates.find((p) => p && fs.existsSync(p));
}

function ensureUserDataInitialized(bundleRoot) {
  const userDataDir = process.env.VOWLENS_DATA_DIR || app.getPath('userData');
  const storagePrivateDir = path.join(userDataDir, 'storage', 'events');
  const storagePublicDir = path.join(userDataDir, 'public', 'uploads');
  const logsDir = path.join(userDataDir, 'logs');
  const backupsDir = path.join(userDataDir, 'backups');
  const dbDir = path.join(userDataDir, 'prisma');
  const dbPath = path.join(dbDir, 'vowlens.db');

  for (const dir of [userDataDir, storagePrivateDir, storagePublicDir, logsDir, backupsDir, dbDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  if (!fs.existsSync(dbPath)) {
    const seedDbCandidates = [
      path.join(bundleRoot, 'prisma', 'seed-vowlens.db'),
      path.resolve(__dirname, '..', 'build', 'electron-app', 'prisma', 'seed-vowlens.db'),
    ];
    const seedDb = seedDbCandidates.find((p) => fs.existsSync(p));
    if (seedDb) {
      fs.copyFileSync(seedDb, dbPath);
    }
  }

  return {
    userDataDir,
    storagePrivateDir,
    storagePublicDir,
    dbPath,
  };
}

function loadOptionalEnvFile(envPath) {
  const out = {};
  try {
    if (!fs.existsSync(envPath)) return out;
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key && val) out[key] = val;
    }
  } catch {
    // ignore malformed optional env
  }
  return out;
}

async function startEmbeddedServer() {
  const devUrl = process.env.VOWLENS_DEV_URL;
  if (devUrl) {
    serverOrigin = devUrl;
    await waitForServer(serverOrigin, 15000);
    return;
  }

  const bundleRoot = getAppBundleRoot();
  const standaloneServer = path.join(bundleRoot, 'server.js');
  if (!fs.existsSync(standaloneServer)) {
    throw new Error(`Packaged server not found at ${standaloneServer}. Run prepare-electron-bundle.cjs first.`);
  }

  const paths = ensureUserDataInitialized(bundleRoot);
  const optionalUserEnv = loadOptionalEnvFile(path.join(paths.userDataDir, '.env'));
  const port = await findFreePort();
  serverOrigin = `http://127.0.0.1:${port}`;

  const modelsDir = fs.existsSync(path.join(bundleRoot, 'models'))
    ? path.join(bundleRoot, 'models')
    : path.resolve(__dirname, '..', 'models');

  const childEnv = {
    ...optionalUserEnv,
    ...process.env,
    NODE_ENV: 'production',
    PORT: String(port),
    HOSTNAME: '127.0.0.1',
    ELECTRON_RUN_AS_NODE: '1',
    VOWLENS_DESKTOP: 'true',
    VOWLENS_DATA_DIR: paths.userDataDir,
    DATABASE_URL: `file:${paths.dbPath}`,
    STORAGE_PRIVATE_DIR: paths.storagePrivateDir,
    STORAGE_PUBLIC_DIR: paths.storagePublicDir,
    VOWLENS_MODELS_DIR: modelsDir,
    APP_URL: serverOrigin,
    NEXT_PUBLIC_APP_URL: serverOrigin,
    STORAGE_PROVIDER: process.env.STORAGE_PROVIDER || 'gdrive',
  };

  const serverLogPath = path.join(paths.userDataDir, 'logs', 'desktop-server.log');
  const logStream = fs.createWriteStream(serverLogPath, { flags: 'a' });
  logStream.write(`\n--- VowLens Studio Boot ${new Date().toISOString()} (${serverOrigin}) ---\n`);

  let earlyExitError = null;
  serverProcess = spawn(process.execPath, [standaloneServer], {
    cwd: bundleRoot,
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  serverProcess.stdout?.on('data', (chunk) => {
    logStream.write(chunk);
    if (process.env.VOWLENS_DEBUG === '1') process.stdout.write(chunk);
  });
  serverProcess.stderr?.on('data', (chunk) => {
    logStream.write(chunk);
    if (process.env.VOWLENS_DEBUG === '1') process.stderr.write(chunk);
  });

  serverProcess.on('exit', (code) => {
    if (!isQuitting && code !== 0) {
      earlyExitError = new Error(`VowLens local studio server exited (code ${code}). Check ${serverLogPath}`);
      console.error(earlyExitError.message);
    }
  });

  await Promise.race([
    waitForServer(serverOrigin, 60000),
    new Promise((_, reject) => {
      const checkExit = setInterval(() => {
        if (earlyExitError) {
          clearInterval(checkExit);
          reject(earlyExitError);
        }
      }, 150);
    }),
  ]);
}

function stopEmbeddedServer() {
  if (!serverProcess || serverProcess.killed) return;
  try {
    serverProcess.kill('SIGTERM');
  } catch {
    // ignore
  }
  serverProcess = null;
}

function isLocalAppOrigin(urlStr) {
  if (!urlStr) return false;
  try {
    const target = new URL(urlStr);
    const origin = new URL(serverOrigin);
    return (
      target.protocol === origin.protocol &&
      (target.hostname === '127.0.0.1' || target.hostname === 'localhost') &&
      String(target.port || '') === String(origin.port || '')
    );
  } catch {
    return false;
  }
}

function isAllowedOrigin(urlStr) {
  if (!urlStr) return false;
  if (isLocalAppOrigin(urlStr)) return true;
  if (urlStr.startsWith('https://accounts.google.com/')) return true;
  return false;
}

function isAuthorizedIpcSender(event) {
  const senderUrl = event.senderFrame?.url || '';
  return isLocalAppOrigin(senderUrl);
}

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 460,
    height: 300,
    frame: false,
    transparent: false,
    resizable: false,
    center: true,
    backgroundColor: '#10131C',
    icon: getIconPath(),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  splashWindow.loadFile(path.join(__dirname, 'splash.html'));
}

function createMainWindow() {
  const state = loadWindowState();
  mainWindow = new BrowserWindow({
    title: 'VowLens Studio',
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    backgroundColor: '#10131C',
    icon: getIconPath(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  if (state.isMaximized) {
    mainWindow.maximize();
  }

  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isAllowedOrigin(targetUrl)) {
      event.preventDefault();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url) && !isLocalAppOrigin(url)) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  mainWindow.once('ready-to-show', () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
      splashWindow = null;
    }
    if (process.env.VOWLENS_SELFTEST !== '1') {
      mainWindow?.show();
      mainWindow?.focus();
    }
  });

  mainWindow.on('close', () => {
    saveWindowState(mainWindow);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadURL(`${serverOrigin}/admin`);
}

async function runDesktopSelfTest() {
  const selfLogPath = path.join(app.getPath('userData'), 'logs', 'selftest.log');
  const logStep = (line) => {
    console.log(line);
    try { fs.appendFileSync(selfLogPath, line + '\n', 'utf8'); } catch {}
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitForReadyOn = async (predicate, desc, timeoutMs = 15000) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const current = mainWindow?.webContents.getURL() || '';
      const loading = mainWindow?.webContents.isLoading() ?? true;
      if (predicate(current) && !loading) {
        await wait(350);
        return mainWindow?.webContents.getURL() || current;
      }
      await wait(150);
    }
    throw new Error(`SelfTest timeout waiting for ${desc}; current URL: ${mainWindow?.webContents.getURL()}`);
  };
  const setReactInput = (selector, value) => `
    (() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) throw new Error('Missing selector: ' + ${JSON.stringify(selector)});
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
    })();
  `;

  try {
    const loginUrl = await waitForReadyOn((u) => u.includes('/admin/login'), '/admin/login redirect');
    if (!isLocalAppOrigin(loginUrl)) {
      throw new Error(`Expected redirect to stay on local app origin, got: ${loginUrl}`);
    }
    logStep(`[SelfTest 1/5] Initial /admin redirect stayed on local origin -> ${loginUrl}`);

    // Navigate via UI link to /admin/register
    await mainWindow.webContents.executeJavaScript(`document.querySelector('a[href="/admin/register"]').click()`);
    await waitForReadyOn((u) => u.includes('/admin/register'), '/admin/register page');

    // Fill registration form and submit
    const email = 'selftest@vowlens.local';
    const password = 'SelfTestPassword#123';
    await mainWindow.webContents.executeJavaScript(`
      ${setReactInput('#studioName', 'SelfTest Studio')}
      ${setReactInput('#ownerName', 'Test Owner')}
      ${setReactInput('#regEmail', email)}
      ${setReactInput('#regPassword', password)}
      document.querySelector('button[type="submit"]').click();
    `);

    await waitForReadyOn((u) => u.includes('/admin/onboarding'), 'redirect to /admin/onboarding after registration');
    const bridgeOk = await mainWindow.webContents.executeJavaScript(`!!(window.vowlensDesktop && window.vowlensDesktop.isElectron)`);
    if (!bridgeOk) throw new Error('window.vowlensDesktop bridge unavailable inside onboarding');
    logStep('[SelfTest 2/5] Studio registration navigated to /admin/onboarding with Electron IPC intact');

    // Sign out
    await mainWindow.webContents.executeJavaScript(`
      Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Sign Out')).click();
    `);
    await waitForReadyOn((u) => u.includes('/admin/login'), 'redirect to /admin/login after logout');
    logStep('[SelfTest 3/5] Sign out returned to /admin/login');

    // Sign back in with exact same credentials via real login form
    await mainWindow.webContents.executeJavaScript(`
      ${setReactInput('#email', email)}
      ${setReactInput('#password', password)}
      document.querySelector('button[type="submit"]').click();
    `);
    await waitForReadyOn((u) => u.includes('/admin/onboarding'), 'redirect to /admin/onboarding after sign-in');
    await wait(1200);
    const stableUrl = mainWindow.webContents.getURL();
    if (!stableUrl.includes('/admin/onboarding')) {
      throw new Error(`Sign-in bounced away from onboarding to: ${stableUrl}`);
    }
    logStep('[SelfTest 4/5] Sign-in landed stably on /admin/onboarding with zero refresh loop');

    // Complete onboarding -> /admin
    await mainWindow.webContents.executeJavaScript(`
      fetch('/api/studio/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'COMPLETE' })
      }).then(() => window.location.assign('/admin'));
    `);
    await waitForReadyOn((u) => /\/admin(\?.*)?$/.test(u), 'redirect to /admin dashboard');
    await wait(800);
    const dashTitle = await mainWindow.webContents.executeJavaScript(`document.body.innerText.slice(0, 200)`);
    if (!dashTitle.includes('Dashboard') && !dashTitle.includes('SelfTest Studio')) {
      throw new Error('Admin dashboard did not render expected workspace content');
    }
    logStep('[SelfTest 5/5] Admin dashboard rendered cleanly inside Electron Chromium');
    logStep('ELECTRON_GUI_SELFTEST_PASSED');
    isQuitting = true;
    stopEmbeddedServer();
    app.exit(0);
  } catch (err) {
    let bodySnippet = '';
    try { bodySnippet = await mainWindow?.webContents.executeJavaScript(`document.body.innerText.slice(0, 300)`); } catch {}
    logStep('ELECTRON_GUI_SELFTEST_FAILED: ' + (err && err.stack ? err.stack : String(err)) + '\nPageText: ' + bodySnippet);
    isQuitting = true;
    stopEmbeddedServer();
    app.exit(1);
  }
}

function registerIpcHandlers() {
  ipcMain.handle('vowlens:window-minimize', (event) => {
    if (!isAuthorizedIpcSender(event)) return;
    mainWindow?.minimize();
  });

  ipcMain.handle('vowlens:window-maximize-toggle', (event) => {
    if (!isAuthorizedIpcSender(event)) return;
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });

  ipcMain.handle('vowlens:window-close', (event) => {
    if (!isAuthorizedIpcSender(event)) return;
    mainWindow?.close();
  });

  ipcMain.handle('vowlens:select-folder', async (event, title) => {
    if (!isAuthorizedIpcSender(event) || !mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 80) : 'Select Folder',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || !res.filePaths.length) return null;
    return res.filePaths[0];
  });

  ipcMain.handle('vowlens:open-external', async (event, url) => {
    if (!isAuthorizedIpcSender(event)) return false;
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return false;
    await shell.openExternal(url);
    return true;
  });

  ipcMain.handle('vowlens:export-diagnostics', async (event, jsonContent) => {
    if (!isAuthorizedIpcSender(event) || !mainWindow) return null;
    if (typeof jsonContent !== 'string' || jsonContent.length > 5 * 1024 * 1024) return null;
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Export VowLens Diagnostics',
      defaultPath: `vowlens-diagnostics-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'JSON Report', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return null;
    fs.writeFileSync(res.filePath, jsonContent, 'utf8');
    return res.filePath;
  });
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  registerIpcHandlers();
  createSplashWindow();
  try {
    await startEmbeddedServer();
    createMainWindow();
    if (process.env.VOWLENS_SELFTEST === '1') {
      void runDesktopSelfTest();
    }
  } catch (err) {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
    }
    dialog.showErrorBox(
      'VowLens Studio Startup Error',
      err instanceof Error ? err.message : 'Unable to start VowLens Studio.'
    );
    app.quit();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  stopEmbeddedServer();
});

app.on('window-all-closed', () => {
  isQuitting = true;
  stopEmbeddedServer();
  app.quit();
});
