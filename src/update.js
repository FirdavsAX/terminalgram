// In-app update (Android only): the latest GitHub release of this repository is compared
// with the installed version; /update downloads its APK (size and SHA-256 checked natively)
// and opens the system installer. Nothing is installed without the user's tap.
import { Capacitor, registerPlugin } from '@capacitor/core';

const Updater = registerPlugin('Updater');
const REPO = 'FirdavsAX/terminalgram';
const LATEST = `https://api.github.com/repos/${REPO}/releases/latest`;
export const RELEASES_PAGE = `https://github.com/${REPO}/releases`;
const ASSET = /^terminalgram-\d+\.\d+\.\d+\.apk$/;
const SEEN_KEY = 'tg_update_seen';
const CHECK_EVERY = 12 * 3600 * 1000; // the startup check runs at most twice a day (API rate limit)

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

/** { version, url, size, sha256 } of the latest release, or null if it has no usable APK. */
export async function latest() {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 15000);
  let r;
  try {
    r = await fetch(LATEST, { headers: { Accept: 'application/vnd.github+json' }, signal: ctl.signal, cache: 'no-store' });
  } catch {
    throw new Error("GitHub'ga ulanib bo'lmadi");
  } finally { clearTimeout(t); }
  if (r.status === 404) return null;
  if (r.status === 403 || r.status === 429) throw new Error("GitHub so'rovlar chegarasi. Birozdan keyin urinib ko'ring");
  if (!r.ok) throw new Error(`GitHub javobi ${r.status}`);
  const j = await r.json();
  if (j.draft || j.prerelease) return null;
  const a = (j.assets || []).find((x) => ASSET.test(x.name));
  const sha = a && String(a.digest || '').replace(/^sha256:/, '');
  if (!a || !/^[0-9a-f]{64}$/.test(sha) || !parse(j.tag_name)) return null;
  return { version: String(j.tag_name).replace(/^v/, ''), url: a.browser_download_url, size: a.size, sha256: sha };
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
