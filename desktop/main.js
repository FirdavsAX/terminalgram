// terminalgram desktop: an Electron window around the same www/ app as Android.
// The page has no Node access (contextIsolation + sandbox); the only bridge is
// preload.js, which exposes an encrypted key/value store (safeStorage).
const { app, BrowserWindow, Menu, ipcMain, net, powerMonitor, protocol, safeStorage, session, shell } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const SCHEME = 'app';
const HOST = 'terminalgram';
const ICON = app.isPackaged ? path.join(process.resourcesPath, 'icon.png') : path.join(__dirname, 'build', 'icon.png');
const WWW = app.isPackaged ? path.join(process.resourcesPath, 'www') : path.join(__dirname, '..', 'www');

// Serve www/ from app://terminalgram/ instead of file:// (a real origin, 'self' in CSP works).
protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

// ---------- encrypted storage ----------
// Values are encrypted with the OS key store (Windows DPAPI, macOS Keychain,
// Linux libsecret/kwallet) and kept in <userData>/secure-store.json.
const STORE_KEYS = new Set(['tg_api_id', 'tg_api_hash', 'tg_session']);
let storeFile = '';
let cache = null;

function encryptionStrong() {
  if (!safeStorage.isEncryptionAvailable()) return false;
  // On Linux without a keyring Chromium falls back to a hard-coded key.
  if (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text') return false;
  return true;
}

function load() {
  if (cache) return cache;
  cache = {};
  try {
    const raw = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
    for (const [k, v] of Object.entries(raw)) {
      if (!STORE_KEYS.has(k) || typeof v !== 'string') continue;
      try { cache[k] = safeStorage.decryptString(Buffer.from(v, 'base64')); } catch { /* unreadable: drop */ }
    }
  } catch { /* no file yet */ }
  return cache;
}

function persist() {
  const out = {};
  for (const [k, v] of Object.entries(cache)) out[k] = safeStorage.encryptString(v).toString('base64');
  const tmp = storeFile + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(out), { mode: 0o600 });
  fs.renameSync(tmp, storeFile);
}

function fromApp(e) {
  // URL.origin is "null" for custom schemes, so compare scheme + host.
  try { const u = new URL(e.senderFrame.url); return u.protocol === `${SCHEME}:` && u.host === HOST; } catch { return false; }
}

ipcMain.on('store:get', (e, k) => {
  e.returnValue = fromApp(e) && STORE_KEYS.has(k) ? (load()[k] || '') : '';
});
// sendSync: the first assignment to e.returnValue is the reply, so assign once.
ipcMain.on('store:set', (e, k, v) => {
  let ok = false;
  if (fromApp(e) && STORE_KEYS.has(k) && typeof v === 'string' && encryptionStrong()) {
    load()[k] = v;
    try { persist(); ok = true; } catch { /* disk error */ }
  }
  e.returnValue = ok;
});
ipcMain.on('store:del', (e, k) => {
  let ok = false;
  if (fromApp(e) && STORE_KEYS.has(k)) {
    delete load()[k];
    try { persist(); ok = true; } catch { /* disk error */ }
  }
  e.returnValue = ok;
});
ipcMain.on('store:info', (e) => {
  e.returnValue = { encrypted: encryptionStrong() };
});

// ---------- updates (GitHub Releases) ----------
// /update in the page: check the latest release, download the installer it lists
// in latest.yml (checked against its sha512), then quit and install it in place.
const RELEASES_URL = 'https://github.com/FirdavsAX/terminalgram/releases/latest';
let updater = null;

function updateMode() {
  if (!app.isPackaged) return 'dev';                           // npm start
  if (process.env.PORTABLE_EXECUTABLE_FILE) return 'portable'; // a portable exe can't replace itself
  if (process.platform === 'linux' && !process.env.APPIMAGE) return 'manual';
  return 'auto';
}

function getUpdater() {
  if (updater) return updater;
  ({ autoUpdater: updater } = require('electron-updater'));
  updater.autoDownload = false;         // only when the user says "ha"
  updater.autoInstallOnAppQuit = false;
  updater.allowPrerelease = false;
  updater.allowDowngrade = false;
  updater.logger = null;
  updater.on('download-progress', (p) => {
    BrowserWindow.getAllWindows().forEach((w) => w.webContents.send('update:progress', Math.floor(p.percent || 0)));
  });
  return updater;
}

function updateError(err) {
  const m = String((err && err.message) || err).split('\n')[0];
  if (/latest(-linux)?\.yml|404/i.test(m)) return "yangi reliz fayllari hali yuklanmagan. Birozdan keyin qayta urinib ko'ring";
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|ERR_INTERNET|ERR_NAME|net::/i.test(m)) return "internetga ulanib bo'lmadi";
  return m.slice(0, 200);
}

ipcMain.handle('update:check', async (e) => {
  if (!fromApp(e)) return { error: 'forbidden' };
  const mode = updateMode();
  const current = app.getVersion();
  if (mode === 'dev') return { mode, current };
  try {
    const r = await getUpdater().checkForUpdates();
    return { mode, current, latest: r && r.updateInfo ? r.updateInfo.version : current, available: !!(r && r.isUpdateAvailable) };
  } catch (err) {
    return { mode, current, error: updateError(err) };
  }
});
ipcMain.handle('update:download', async (e) => {
  if (!fromApp(e) || updateMode() !== 'auto') return { error: 'forbidden' };
  try { await getUpdater().downloadUpdate(); return { ok: true }; } catch (err) { return { error: updateError(err) }; }
});
ipcMain.handle('update:install', (e) => {
  if (!fromApp(e) || updateMode() !== 'auto' || !updater) return { error: 'forbidden' };
  // Silent install into the same folder, then start the new version.
  setImmediate(() => updater.quitAndInstall(true, true));
  return { ok: true };
});
ipcMain.handle('update:releases', (e) => {
  if (!fromApp(e)) return false;
  shell.openExternal(RELEASES_URL);
  return true;
});

// ---------- window ----------
function systemName() {
  const p = { win32: 'Windows', darwin: 'macOS', linux: 'Linux' }[process.platform] || process.platform;
  return `${p} ${os.release()}`;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 900,
    height: 720,
    minWidth: 420,
    minHeight: 400,
    backgroundColor: '#0c0c0c',
    icon: ICON,
    title: 'terminalgram',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webviewTag: false,
      spellcheck: false,
      additionalArguments: [`--tg-system=${systemName()}`],
    },
  });
  // Like FLAG_SECURE on Android: screenshots, screen recording and screen sharing
  // get a black or empty window instead of the chats (Windows and macOS; no effect on Linux).
  win.setContentProtection(true);
  win.once('ready-to-show', () => win.show());

  // Never navigate away from the app or open new windows inside it.
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`${SCHEME}://${HOST}/`)) e.preventDefault();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  win.loadURL(`${SCHEME}://${HOST}/index.html`);
  return win;
}

function buildMenu() {
  if (process.platform !== 'darwin') { Menu.setApplicationMenu(null); return; }
  // macOS needs an app/edit menu for Cmd+Q, Cmd+C/V etc.
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]));
}

// One instance only: two clients on the same session would fight (AUTH_KEY_DUPLICATED).
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [w] = BrowserWindow.getAllWindows();
    if (w) { if (w.isMinimized()) w.restore(); w.focus(); }
  });

  app.whenReady().then(() => {
    storeFile = path.join(app.getPath('userData'), 'secure-store.json');

    // After sleep the WebSocket is usually dead but still looks open: tell the page,
    // which opens a fresh one (same as the browser "online" event).
    const wake = () => BrowserWindow.getAllWindows().forEach((w) => w.webContents.send('power:resume'));
    powerMonitor.on('resume', wake);
    powerMonitor.on('unlock-screen', wake);

    protocol.handle(SCHEME, (req) => {
      const u = new URL(req.url);
      const rel = path.normalize(decodeURIComponent(u.pathname)).replace(/^([/\\])+/, '');
      const file = path.join(WWW, rel);
      if (u.host !== HOST || !file.startsWith(WWW + path.sep) || !fs.existsSync(file)) {
        return new Response('not found', { status: 404 });
      }
      return net.fetch(pathToFileURL(file).toString());
    });

    // No camera, mic, notifications, etc.
    session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
    session.defaultSession.setPermissionCheckHandler(() => false);

    buildMenu();
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });

  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
