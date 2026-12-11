// Local key/value storage.
// - Android: the app-private WebView localStorage; android:allowBackup="false"
//   keeps it out of adb / cloud backups.
// - Desktop (Electron): window.terminalgramDesktop.store from desktop/preload.js,
//   encrypted with the OS key store (DPAPI / Keychain / libsecret).
const KEYS = { apiId: 'tg_api_id', apiHash: 'tg_api_hash', session: 'tg_session' };

const desktop = typeof window !== 'undefined' && window.terminalgramDesktop && window.terminalgramDesktop.store;

function get(k) {
  try { return (desktop ? desktop.get(k) : localStorage.getItem(k)) || ''; } catch { return ''; }
}
function set(k, v) {
  try { if (desktop) desktop.set(k, v); else localStorage.setItem(k, v); } catch { /* storage unavailable */ }
}
function del(k) {
  try { if (desktop) desktop.del(k); else localStorage.removeItem(k); } catch { /* storage unavailable */ }
}

export const store = {
  getCreds() {
    const apiId = parseInt(get(KEYS.apiId), 10);
    const apiHash = get(KEYS.apiHash);
    return isValidApiId(apiId) && isValidApiHash(apiHash) ? { apiId, apiHash } : null;
  },
  saveCreds({ apiId, apiHash }) { set(KEYS.apiId, String(apiId)); set(KEYS.apiHash, apiHash); },
  getSession: () => get(KEYS.session),
  saveSession: (s) => set(KEYS.session, s),
  clearSession: () => del(KEYS.session),
  clearAll() { Object.values(KEYS).forEach(del); },
  /** Desktop only: false when the OS has no secure key store (e.g. Linux without a keyring). */
  encrypted() {
    if (!desktop) return true;
    try { return !!desktop.info().encrypted; } catch { return false; }
  },
};

export const isValidApiId = (n) => Number.isInteger(n) && n > 0;
export const isValidApiHash = (s) => /^[a-f0-9]{32}$/i.test(s);
