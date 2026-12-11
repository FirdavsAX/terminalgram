// Local key/value storage. On Android this is the app-private WebView storage;
// android:allowBackup="false" keeps it out of adb / cloud backups.
const KEYS = { apiId: 'tg_api_id', apiHash: 'tg_api_hash', session: 'tg_session' };

function get(k) { try { return localStorage.getItem(k) || ''; } catch { return ''; } }
function set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } }
function del(k) { try { localStorage.removeItem(k); } catch { /* storage unavailable */ } }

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
};

export const isValidApiId = (n) => Number.isInteger(n) && n > 0;
export const isValidApiHash = (s) => /^[a-f0-9]{32}$/i.test(s);
