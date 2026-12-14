// state.json: chat list, open chat and #N numbering. No secrets and no message text.
import fs from 'node:fs';
import { STATE, ensureDir } from './paths.js';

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
