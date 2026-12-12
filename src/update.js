// In-app update (Android only): the latest GitHub release of this repository is compared
// with the installed version; /update downloads its APK (size and SHA-256 checked natively)
// and opens the system installer. Nothing is installed without the user's tap.
import { Capacitor, registerPlugin } from '@capacitor/core';

const Updater = registerPlugin('Updater');
const REPO = 'FirdavsAX/terminalgram';
export const RELEASES_PAGE = `https://github.com/${REPO}/releases`;
const SEEN_KEY = 'tg_update_seen';
const CHECK_EVERY = 12 * 3600 * 1000; // the startup check runs at most twice a day

export const supported = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

/** "1.2.3", "v1.2.3", "1.2.3-dev.21" -> [1, 2, 3]; null if not a version. */
function parse(v) {
  const m = String(v || '').match(/^v?(\d+)\.(\d+)\.(\d+)/);
  return m ? m.slice(1).map(Number) : null;
}

/**
 * true if release `a` is newer than installed `b`. Only the X.Y.Z part counts, so a
 * 1.0.0-dev.N test build is not offered 1.0.0 (that would be a lower versionCode).
 */
export function newer(a, b) {
  const x = parse(a); const y = parse(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

export async function installed() {
  return Updater.getInfo(); // { versionName, versionCode, canInstall }
}

/**
 * { version, url, size, sha256 } of the latest release, or null if it has no Android update.
 * Reads latest-android.json, which the release job (apk.yml) attaches to every release.
 * It is fetched natively from a release download URL, not from api.github.com: the API
 * allows only 60 requests an hour per IP, and many phones share one IP.
 */
export async function latest() {
  const { json } = await Updater.latest();
  if (!json) return null;
  let j;
  try { j = JSON.parse(json); } catch { throw new Error("yangilanish ma'lumoti buzilgan"); }
  const version = String(j.version || '');
  if (!/^\d+\.\d+\.\d+$/.test(version) || j.apk !== `terminalgram-${version}.apk`
    || !Number.isInteger(j.size) || j.size <= 0 || !/^[0-9a-f]{64}$/.test(String(j.sha256 || ''))) {
    throw new Error("yangilanish ma'lumoti noto'g'ri");
  }
  return { version, url: `https://github.com/${REPO}/releases/download/v${version}/${j.apk}`, size: j.size, sha256: j.sha256 };
}

/** Startup check: returns { current, next } when a newer release exists and was not checked recently. */
export async function checkQuietly() {
  if (!supported()) return null;
  let seen = {};
  try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}'); } catch { /* ignore */ }
  const { versionName } = await installed();
  let next = null;
  if (seen.at && Date.now() - seen.at < CHECK_EVERY) next = seen.version ? { version: seen.version } : null;
  else {
    next = await latest();
    localStorage.setItem(SEEN_KEY, JSON.stringify({ at: Date.now(), version: next ? next.version : '' }));
  }
  return next && newer(next.version, versionName) ? { current: versionName, next } : null;
}

/** Downloads the release APK; onProgress(got, total). */
export async function download(rel, onProgress) {
  const sub = await Updater.addListener('progress', (p) => onProgress(p.got, p.total));
  try {
    await Updater.download({ url: rel.url, size: rel.size, sha256: rel.sha256 });
  } finally { sub.remove(); }
}

/** Opens the installer. { needsPermission: true } when Android first asks to allow installs from this app. */
export async function install() {
  return Updater.install();
}
