// Printing messages of the open chat.
import { dim, green, cyan, print, note } from '../ui.js';
import { clean, msgText, senderName, hhmm, dayKey, dayLabel } from '../format.js';
import { net } from '../client/net.js';
import { st, persist } from '../state/session.js';
import { entityOf } from '../chats/select.js';
import { numOf, track } from './numbering.js';

function snippet(m) {
  const t = clean(msgText(m)).replace(/\s+/g, ' ').trim();
  return t.length > 40 ? t.slice(0, 40) + '…' : t;
}
export const remember = (m) => { st.chat.info[m.id] = { who: senderName(m, st.chat.name), text: snippet(m) }; };

export function render(m) {
  remember(m);
  const day = dayKey(m.date);
  if (day !== st.day) { st.day = day; print(dim(`── ${dayLabel(m.date)} ──`)); }
  const who = m.out ? green('you') : cyan(senderName(m, st.chat.name).toLowerCase());
  print(`${dim(hhmm(m.date))} ${who} ${dim('#' + numOf(m.id))}`);
  const ref = m.replyTo && m.replyTo.replyToMsgId;
  if (ref) {
    const i = st.chat.info[ref];
    const n = numOf(ref);
    print(dim(`  ↳ ${n ? '#' + n + ' ' : ''}${i ? `${i.who}: ${i.text}` : '[xabar]'}`));
  }
  print(msgText(m));
}

/**
 * Prints messages (oldest first) that were not printed yet; quoted messages that are not loaded are
 * fetched in one request. Ids are claimed in st.shown BEFORE the first await, so two concurrent calls
 * (a live event and the echo of our own send) can never print the same message twice.
 * newAfter: incoming messages with id > newAfter are "new"; a "── N ta yangi ──" line precedes the first.
 */
export async function showMsgs(msgs, { newAfter = 0 } = {}) {
  const fresh = [];
  for (const m of msgs) if (!st.shown.has(m.id)) { st.shown.add(m.id); fresh.push(m); }
  if (!fresh.length) return;
  const shifted = track(fresh);
  const need = [...new Set(fresh.map((m) => m.replyTo && m.replyTo.replyToMsgId).filter((id) => id && !st.chat.info[id]))];
  fresh.forEach(remember);
  if (need.length && st.client) {
    try {
      const r = await net(st.client.getMessages(await entityOf(), { ids: need }));
      [...r].filter(Boolean).forEach(remember);
    } catch { /* quote stays "[xabar]" */ }
  }
  const isNew = (m) => newAfter > 0 && !m.out && m.id > newAfter;
  let divider = !fresh.some(isNew);
  for (const m of fresh) {
    if (!divider && isNew(m)) {
      divider = true;
      print(dim(`── ${fresh.filter(isNew).length} ta yangi ──`));
    }
    render(m);
    if (!st.chat.oldest || m.id < st.chat.oldest) st.chat.oldest = m.id;
    if (m.out && m.id > st.chat.lastOwn) st.chat.lastOwn = m.id;
    if (!m.out && m.id > st.chat.lastIn) st.chat.lastIn = m.id;
  }
  if (shifted) note("raqamlar vaqt bo'yicha yangilandi: #1 eng eski xabar");
  persist();
}
