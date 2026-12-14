import { PAGE } from '../config.js';
import { note, sep } from '../ui.js';
import { net } from '../client/net.js';
import { connect } from '../client/connect.js';
import { st } from '../state/session.js';
import { needChat, entityOf } from '../chats/select.js';
import { showMsgs } from '../messages/render.js';

export const more = {
  help: 'eskiroq xabarlar',
  async run() {
    if (needChat()) return;
    const r = await net((await connect()).getMessages(await entityOf(), { limit: PAGE, offsetId: st.chat.oldest || 0 }));
    if (!r.length) { note("boshqa xabar yo'q"); return; }
    sep('eskiroq'); st.day = '';
    await showMsgs([...r].reverse());
    note("raqamlar o'zgargan bo'lishi mumkin: #1 eng eski xabar");
  },
};
