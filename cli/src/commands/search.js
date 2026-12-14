import { PAGE } from '../config.js';
import { note, sep } from '../ui.js';
import { net } from '../client/net.js';
import { connect } from '../client/connect.js';
import { st, persist } from '../state/session.js';
import { needChat, entityOf } from '../chats/select.js';
import { track } from '../messages/numbering.js';
import { remember, render } from '../messages/render.js';

export const search = {
  args: "so'z", help: 'chatda qidirish',
  async run(arg) {
    if (needChat()) return;
    if (!arg) { note("davs -search so'z"); return; }
    const r = await net((await connect()).getMessages(await entityOf(), { search: arg, limit: PAGE }));
    sep(`qidiruv: ${arg}`); st.day = '';
    const found = [...r].reverse();
    track(found); found.forEach(remember);
    for (const m of found) render(m);
    persist();
    note(`${r.length} ta topildi`);
  },
};
