import { note, ok, ask } from '../ui.js';
import { net } from '../client/net.js';
import { connect } from '../client/connect.js';
import { st, persist } from '../state/session.js';
import { needChat, entityOf } from '../chats/select.js';
import { idOf, numOf } from '../messages/numbering.js';

export const del = {
  args: '[N...]', help: "#N xabarni o'chirish (N siz: oxirgi xabaringiz)",
  async run(arg) {
    if (needChat()) return;
    const nums = (arg.match(/\d+/g) || []).map(Number);
    let ids = nums.map(idOf);
    const bad = nums.filter((n, i) => !ids[i]);
    if (bad.length) { note(`bunday raqamli xabar yo'q: ${bad.map((n) => '#' + n).join(' ')}`); return; }
    if (!ids.length) {
      if (!st.chat.lastOwn) { note("o'chirish uchun xabaringiz yo'q. davs -delete N"); return; }
      ids = [st.chat.lastOwn];
    }
    ids = [...new Set(ids)].slice(0, 100);
    const label = ids.map((id) => '#' + numOf(id)).join(' ');
    const a = (await ask(`${label} o'chirilsinmi? ha = hamma uchun, men = faqat menda`)).toLowerCase();
    if (a !== 'ha' && a !== 'men') { note('bekor qilindi'); return; }
    await net((await connect()).deleteMessages(await entityOf(), ids, { revoke: a === 'ha' }));
    ids.forEach((id) => { if (st.chat.info[id]) st.chat.info[id].text = "[o'chirildi]"; });
    if (ids.includes(st.chat.lastOwn)) st.chat.lastOwn = 0;
    persist();
    ok(`${label} o'chirildi` + (a === 'ha' ? '' : ' (faqat sizda)'));
  },
};
