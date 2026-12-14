// -unread: prints the unread messages of the unread chats (no -chats needed first) and marks them read.
// -unread N | name: the same for one chat, which stays open.
import { UNREAD_CHATS, UNREAD_PER_CHAT } from '../config.js';
import { note, sep } from '../ui.js';
import { st, persist } from '../state/session.js';
import { loadDialogs, unreadSlice } from '../chats/dialogs.js';
import { useChat } from '../chats/select.js';
import { showMsgs } from '../messages/render.js';
import { fetchUnread, markReadUpTo, newestId } from '../messages/readstate.js';
import { openByArg } from '../messages/open.js';

export const unread = {
  args: '[N | ism]', help: "o'qilmagan xabarlarni ko'rsatish va o'qilgan deb belgilash",
  async run(arg) {
    if (arg) { await openByArg(arg); return; }
    const list = await loadDialogs();
    const targets = st.dialogs.map((d, k) => ({ d, k, live: list[k] })).filter((x) => x.d.unread > 0);
    if (!targets.length) { note("o'qilmagan xabar yo'q"); return; }
    const batch = targets.slice(0, UNREAD_CHATS);
    for (const { d, k, live } of batch) {
      const slice = unreadSlice(live);
      useChat(d, live);
      sep(`${k + 1}. ${d.name}`);
      const msgs = await fetchUnread(live.entity, slice, UNREAD_PER_CHAT);
      await showMsgs(msgs, { newAfter: slice.readMax });
      const upTo = newestId(msgs);
      const cut = msgs.length >= UNREAD_PER_CHAT && slice.count > msgs.length;
      if (upTo && await markReadUpTo(live.entity, upTo)) {
        const seen = msgs.filter((m) => !m.out && m.id > slice.readMax).length;
        d.unread = cut ? Math.max(0, slice.count - seen) : 0;
      }
      if (cut) note(`yana o'qilmagan xabarlar bor: davs -open ${k + 1}`);
    }
    if (targets.length > batch.length) note(`yana ${targets.length - batch.length} ta chatda o'qilmagan xabar bor: davs -unread`);
    if (batch.length !== 1) { st.chat = null; st.entity = null; }   // several chats: none stays open
    persist();
  },
};
