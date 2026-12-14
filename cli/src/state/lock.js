// davs.lock: one process per Telegram session (a second one would trigger AUTH_KEY_DUPLICATED).
import fs from 'node:fs';
import { LOCK, ensureDir } from './paths.js';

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
