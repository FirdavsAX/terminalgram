// Secrets (api_id, api_hash, session) in secure.bin: DPAPI-encrypted on Windows, 0600 file elsewhere.
import fs from 'node:fs';
import { WIN, SECURE, ensureDir } from './paths.js';
import { dpapi } from './dpapi.js';

const SECRET_KEYS = ['tg_api_id', 'tg_api_hash', 'tg_session'];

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
