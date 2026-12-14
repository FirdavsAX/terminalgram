// Live incoming messages (interactive mode only).
//  - open chat: printed, then marked read up to that message
//  - other chats: a one-line notice and the unread counter goes up; the text is NOT shown, so nothing is marked read
import { clean, senderName } from '../format.js';
import { note } from '../ui.js';
import { gram } from '../client/gram.js';
import { connect } from '../client/connect.js';
import { st, persist, sameId } from '../state/session.js';
import { showMsgs } from './render.js';
import { markReadUpTo } from './readstate.js';

async function onMessage(m, redraw) {
  if (!m || m.chatId == null) return;
  if (st.chat && sameId(m.chatId, st.chat.id)) {
    await showMsgs([m]);
    if (!m.out) await markReadUpTo(st.entity || m.chatId, m.id);
    redraw();
    return;
  }
  if (m.out) return;
  const d = st.dialogs.find((x) => sameId(x.id, m.chatId));
  if (d) { d.unread++; persist(); }
  note(`● ${clean(d ? d.name : senderName(m, '?'))}: yangi xabar${d ? ` (+${d.unread})` : ''}`);
  redraw();
}

export async function attachLiveMessages(redraw) {
  const { NewMessage } = await gram();
  const client = await connect();
  let queue = Promise.resolve();   // events are handled one at a time, in arrival order
  client.addEventHandler((ev) => {
    queue = queue.then(() => onMessage(ev.message, redraw)).catch(() => { /* a failed render must not crash the session */ });
  }, new NewMessage({}));
}
