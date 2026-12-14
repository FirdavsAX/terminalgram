// The chat list: fetching it, numbering it (state.json keeps the numbers), printing it.
import { dialogName, shortTime } from '../format.js';
import { bold, print, note, sep } from '../ui.js';
import { net } from '../client/net.js';
import { connect } from '../client/connect.js';
import { st, persist } from '../state/session.js';

/** { count, readMax } of a live dialog: unread messages (a manual "mark unread" counts as 1) and the last read incoming id. */
export function unreadSlice(live) {
  const raw = live.dialog || {};
  const count = live.unreadCount || 0;
  return { count: count || (raw.unreadMark ? 1 : 0), readMax: Number(raw.readInboxMaxId) || 0 };
}

export async function liveDialogs() { return net((await connect()).getDialogs({ limit: 100 })); }

/** Fetches the list and stores the first 30 as the numbered list. Returns the raw dialogs (same order). */
export async function loadDialogs() {
  const list = await liveDialogs();
  st.dialogs = list.slice(0, 30).map((d) => ({ id: String(d.id), name: dialogName(d, 64), unread: unreadSlice(d).count, date: d.date || 0 }));
  persist();
  return list;
}

export function printDialogs(list) {
  sep();
  if (!list.length) note("  (bo'sh)");
  const w = String(st.dialogs.length).length;
  for (const d of list) {
    const i = st.dialogs.indexOf(d) + 1;
    const un = d.unread ? '+' + d.unread : '';
    const line = ` ${String(i).padStart(w)} ${d.name.slice(0, 40).padEnd(24)} ${un.padStart(5)}  ${shortTime(d.date)}`;
    print(d.unread ? bold(line) : line);
  }
  sep();
  note(`${st.dialogs.reduce((a, d) => a + d.unread, 0)} ta o'qilmagan, ${st.dialogs.length} ta chat`);
}
