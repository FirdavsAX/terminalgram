// Choosing the open chat: by number, by name, or the already open one.
import { clean } from '../format.js';
import { print, note } from '../ui.js';
import { st, sameId } from '../state/session.js';
import { liveDialogs, loadDialogs } from './dialogs.js';

/** Makes `rec` (an entry of st.dialogs) the open chat; `live` is its fresh Telegram dialog. Numbering restarts. */
export function useChat(rec, live) {
  st.entity = live.entity;
  st.chat = { id: rec.id, name: rec.name, ids: [], info: {}, oldest: 0, lastIn: 0, lastOwn: 0 };
  st.shown = new Set();
  st.day = '';
}

/** Opens chat N of the last list. Returns the live dialog, or null (with an explanation). */
export async function selectChat(i) {
  if (!st.dialogs.length) await loadDialogs();
  const c = st.dialogs[i - 1];
  if (!Number.isInteger(i) || !c) { note("bunday chat yo'q. davs -chats"); return null; }
  const live = (await liveDialogs()).find((d) => sameId(d.id, c.id));
  if (!live) { note('chat topilmadi. davs -chats bilan ro\'yxatni yangilang'); return null; }
  useChat(c, live);
  return live;
}

/** Live dialog of the open chat (also fills st.entity). */
export async function liveOfOpenChat() {
  const live = (await liveDialogs()).find((d) => sameId(d.id, st.chat.id));
  if (!live) throw new Error("chat topilmadi. davs -open N bilan qayta oching");
  st.entity = live.entity;
  return live;
}

export async function entityOf() {
  if (st.entity) return st.entity;
  return (await liveOfOpenChat()).entity;
}

/** "3" -> 3; "ali" -> the one chat whose name contains it; "" -> the open chat. 0 when none (explains why). */
export async function resolveChat(arg) {
  if (/^\d+$/.test(arg)) return parseInt(arg, 10);
  if (!st.dialogs.length) await loadDialogs();
  if (!arg) {
    const i = st.chat ? st.dialogs.findIndex((d) => sameId(d.id, st.chat.id)) + 1 : 0;
    if (!i) note(st.chat ? 'chat ro\'yxatda yo\'q. davs -chats' : 'davs -open N  yoki  davs -open ism');
    return i;
  }
  const q = arg.toLowerCase();
  const hits = st.dialogs.map((d, k) => ({ d, n: k + 1 })).filter(({ d }) => d.name.toLowerCase().includes(q));
  if (hits.length === 1) return hits[0].n;
  if (!hits.length) note(`"${clean(arg)}" nomli chat yo'q. davs -chats`);
  else { note('bir nechta mos chat, raqamini yozing:'); hits.forEach(({ d, n }) => print(`  ${n} ${d.name}`)); }
  return 0;
}

export const needChat = () => { if (st.chat) return false; note('avval davs -open N'); return true; };
