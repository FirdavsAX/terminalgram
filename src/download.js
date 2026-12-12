// Saving downloaded media. Android: public Documents/terminalgram/<chat>/ through the
// Capacitor Filesystem plugin (visible in the Files app and the gallery). Browser and
// desktop: the usual browser download. A saved file is never opened automatically.
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Buffer } from 'buffer';

const ROOT = 'terminalgram';
const CHUNK = 3 * 1024 * 1024; // bytes per bridge call (4 MB as base64)

export const native = () => Capacitor.isNativePlatform();

async function exists(path) {
  try { await Filesystem.stat({ path, directory: Directory.Documents }); return true; } catch { return false; }
}

async function freePath(dir, name) {
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  for (let i = 0; i < 1000; i++) {
    const p = `${dir}/${i ? `${stem} (${i})${ext}` : name}`;
    if (!(await exists(p)) && !(await exists(p + '.part'))) return p;
  }
  throw new Error('bo\'sh fayl nomi topilmadi');
}

/**
 * Writes `bytes` (Uint8Array) as `folder/name` and returns where it went, for the user.
 * Never overwrites: "nom (1).jpg". Writes "*.part" first and renames it when complete.
 */
export async function saveFile(folder, name, bytes) {
  if (!native()) {
    const url = URL.createObjectURL(new Blob([bytes]));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return `brauzer yuklamalari: ${name}`;
  }
  const dir = `${ROOT}/${folder}`;
  try {
    await Filesystem.mkdir({ path: dir, directory: Directory.Documents, recursive: true });
  } catch (e) {
    if (!(await exists(dir))) throw storageError(e);
  }
  const dest = await freePath(dir, name);
  const part = dest + '.part';
  try {
    for (let off = 0; off === 0 || off < bytes.length; off += CHUNK) {
      const data = Buffer.from(bytes.buffer, bytes.byteOffset + off, Math.min(CHUNK, bytes.length - off)).toString('base64');
      const opts = { path: part, data, directory: Directory.Documents };
      if (off === 0) await Filesystem.writeFile(opts); else await Filesystem.appendFile(opts);
    }
    await Filesystem.rename({ from: part, to: dest, directory: Directory.Documents, toDirectory: Directory.Documents });
  } catch (e) {
    try { await Filesystem.deleteFile({ path: part, directory: Directory.Documents }); } catch { /* nothing written */ }
    throw storageError(e);
  }
  return `Documents/${dest}`;
}

function storageError(e) {
  const t = (e && e.message) || String(e);
  if (/permission/i.test(t)) return new Error("xotiraga yozishga ruxsat berilmadi. Sozlamalar → Ilovalar → terminalgram → Ruxsatlar");
  if (/space|ENOSPC/i.test(t)) return new Error("telefonda joy yetmadi");
  return new Error('faylni saqlab bo\'lmadi: ' + t);
}
