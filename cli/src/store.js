// Local storage for davs.
//  - secrets (api_id, api_hash, session): encrypted with Windows DPAPI (current user) in secure.bin
//  - state (chat list, open chat, #N numbering): plain JSON in state.json, no secrets
//  - lock: davs.lock, so two davs processes never share one session (AUTH_KEY_DUPLICATED)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const WIN = process.platform === 'win32';
export const DIR = process.env.DAVS_HOME
  || (WIN ? path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'terminalgram-cli')
    : path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'terminalgram-cli'));
const SECURE = path.join(DIR, 'secure.bin');
const STATE = path.join(DIR, 'state.json');
const LOCK = path.join(DIR, 'davs.lock');

const SECRET_KEYS = ['tg_api_id', 'tg_api_hash', 'tg_session'];

function ensureDir() { fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); }

// ---------- DPAPI through PowerShell (data goes over stdin, never on a command line) ----------
function dpapi(mode, input) {
  const method = mode === 'protect' ? 'Protect' : 'Unprotect';
  const script = '$ErrorActionPreference="Stop";Add-Type -AssemblyName System.Security;'
    + '$b=[Convert]::FromBase64String([Console]::In.ReadToEnd().Trim());'
    + `$r=[Security.Cryptography.ProtectedData]::${method}($b,$null,'CurrentUser');`
    + '[Console]::Out.Write([Convert]::ToBase64String($r))';
  let r;
  for (let attempt = 0; attempt < 2; attempt++) {   // PowerShell start-up can fail once on a busy machine
    r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { input, encoding: 'utf8', windowsHide: true, timeout: 30000 });
    if (r.status === 0 && !r.error) break;
  }
  if (r.status !== 0 || r.error) {
    const why = r.error ? r.error.code || r.error.message : String(r.stderr || '').trim().split('\n')[0];
    throw new Error('DPAPI ishlamadi' + (why ? ': ' + String(why).slice(0, 160) : ''));
  }
  return r.stdout.trim();
}

/** true when secrets are protected by the OS (Windows DPAPI). */
export const encrypted = () => WIN;

let secrets = null;

function loadSecrets() {
  if (secrets) return secrets;
  secrets = {};
  try {
    let raw = fs.readFileSync(SECURE, 'utf8').trim();
    if (WIN) raw = Buffer.from(dpapi('unprotect', raw), 'base64').toString('utf8');
    else raw = Buffer.from(raw, 'base64').toString('utf8');
    const o = JSON.parse(raw);
    for (const k of SECRET_KEYS) if (typeof o[k] === 'string') secrets[k] = o[k];
  } catch { /* no file yet or unreadable: treat as logged out */ }
  return secrets;
}

function saveSecrets() {
  ensureDir();
  const json = Buffer.from(JSON.stringify(secrets), 'utf8').toString('base64');
  const data = WIN ? dpapi('protect', json) : json;
  const tmp = SECURE + '.tmp';
  fs.writeFileSync(tmp, data, { mode: 0o600 });
  fs.renameSync(tmp, SECURE);
}

export const isValidApiId = (n) => Number.isInteger(n) && n > 0 && n < 2 ** 31;
export const isValidApiHash = (s) => /^[0-9a-f]{32}$/i.test(String(s || ''));

export const store = {
  getCreds() {
    const s = loadSecrets();
    const apiId = parseInt(s.tg_api_id, 10);
    return isValidApiId(apiId) && isValidApiHash(s.tg_api_hash) ? { apiId, apiHash: s.tg_api_hash } : null;
  },
  saveCreds({ apiId, apiHash }) { loadSecrets().tg_api_id = String(apiId); secrets.tg_api_hash = apiHash; saveSecrets(); },
  getSession() { return loadSecrets().tg_session || ''; },
  saveSession(v) { loadSecrets().tg_session = v; saveSecrets(); },
  clearSession() { delete loadSecrets().tg_session; saveSecrets(); },
  clearAll() { secrets = {}; try { fs.rmSync(SECURE, { force: true }); } catch { /* ignore */ } },
};

// ---------- non-secret state ----------
export function loadState() {
  const empty = { dialogs: [], chat: null };
  try {
    const s = JSON.parse(fs.readFileSync(STATE, 'utf8'));
    const c = s.chat;
    const chat = c && typeof c.id === 'string' && Array.isArray(c.ids)
      ? {
        id: c.id, name: String(c.name || '?'), ids: c.ids.filter(Number.isInteger),
        info: c.info && typeof c.info === 'object' ? c.info : {},
        oldest: Number(c.oldest) || 0, lastIn: Number(c.lastIn) || 0, lastOwn: Number(c.lastOwn) || 0,
      } : null;
    const dialogs = (Array.isArray(s.dialogs) ? s.dialogs : [])
      .filter((d) => d && typeof d.id === 'string' && typeof d.name === 'string')
      .map((d) => ({ id: d.id, name: d.name, unread: Number(d.unread) || 0, date: Number(d.date) || 0 }));
    return { dialogs, chat };
  } catch { return empty; }
}

export function saveState(s) {
  ensureDir();
  const tmp = STATE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(s), { mode: 0o600 });
  fs.renameSync(tmp, STATE);
}

export function clearState() { try { fs.rmSync(STATE, { force: true }); } catch { /* ignore */ } }

// ---------- single-instance lock ----------
function alive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

/** Takes the lock or throws with the PID of the davs that holds it. */
export function acquireLock() {
  ensureDir();
  for (let i = 0; i < 2; i++) {
    try {
      const fd = fs.openSync(LOCK, 'wx', 0o600);
      fs.writeSync(fd, String(process.pid));
      fs.closeSync(fd);
      process.on('exit', releaseLock);
      return;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let pid = 0; let age = Infinity;
      try { pid = parseInt(fs.readFileSync(LOCK, 'utf8'), 10); age = Date.now() - fs.statSync(LOCK).mtimeMs; } catch { continue; }
      // An empty file younger than 3 s is a lock being written by another davs right now.
      if (!pid && age < 3000) throw new Error('davs hozirgina ishga tushmoqda. Bir soniyadan keyin qayta urinib ko\'ring');
      if (pid && alive(pid)) throw new Error(`davs allaqachon ishlayapti (PID ${pid}). Bitta sessiyani ikki joyda ochib bo'lmaydi. Agar u ishlamayotgan bo'lsa, ${LOCK} faylini o'chiring`);
      try { fs.rmSync(LOCK, { force: true }); } catch { /* stale lock */ }
    }
  }
  throw new Error('davs.lock faylini olib bo\'lmadi');
}

export function releaseLock() {
  try {
    if (parseInt(fs.readFileSync(LOCK, 'utf8'), 10) === process.pid) fs.rmSync(LOCK, { force: true });
  } catch { /* already gone */ }
}
