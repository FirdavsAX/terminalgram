// Opening a chat: print the recent / unread messages, then mark the chat read up to what was printed.
import { PAGE, UNREAD_CAP } from '../config.js';
import { note, sep } from '../ui.js';
import { st, persist, sameId } from '../state/session.js';
import { unreadSlice } from '../chats/dialogs.js';
import { selectChat, liveOfOpenChat, resolveChat } from '../chats/select.js';
import { showMsgs } from './render.js';
import { markReadUpTo, fetchAfter, fetchRecent, fetchUnread, newestId } from './readstate.js';

/** Shows the (already selected) chat. refresh: only what is new since the last known message. */
export async function showChat(live, { refresh = false } = {}) {
  const slice = unreadSlice(live);
  const { count, readMax } = slice;
  const entity = st.entity;
  let msgs;
  let cut = false;   // more unread messages exist than were fetched
  if (refresh) {
    const lastId = st.chat.ids.length ? st.chat.ids[st.chat.ids.length - 1] : 0;
    // Still-unread messages are printed again (they were never marked read); otherwise only newer ones.
    msgs = await fetchAfter(entity, count > 0 && readMax ? Math.min(readMax, lastId) : lastId, UNREAD_CAP);
    cut = msgs.length >= UNREAD_CAP;
    if (!msgs.length) note("yangi xabar yo'q");
  } else if (count > PAGE) {
    msgs = await fetchUnread(entity, slice, UNREAD_CAP);
    cut = msgs.length >= UNREAD_CAP;
  } else {
    msgs = await fetchRecent(entity, PAGE);
    if (!msgs.length) note("  (xabar yo'q)");
  }
  await showMsgs(msgs, { newAfter: count > 0 ? readMax : 0 });
  const upTo = newestId(msgs);
  if (upTo && await markReadUpTo(entity, upTo)) {
    const d = st.dialogs.find((x) => sameId(x.id, st.chat.id));
    if (d) {
      const seen = msgs.filter((m) => !m.out && m.id > readMax).length;
      d.unread = cut ? Math.max(0, count - seen) : 0;
    }
  }
  if (cut) note('yana xabarlar bor: davs -open (yangilash)');
  persist();
}

/** `-open N | name | (empty)`; also used by `-unread N`. */
export async function openByArg(arg) {
  if (!arg && st.chat) {
    const live = await liveOfOpenChat();
    sep(st.chat.name);
    await showChat(live, { refresh: true });
    return;
  }
  const i = await resolveChat(arg);
  if (!i) return;
  const live = await selectChat(i);
  if (!live) return;
  sep(st.chat.name);
  await showChat(live);
}
