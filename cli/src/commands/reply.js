import { note } from '../ui.js';
import { st } from '../state/session.js';
import { needChat } from '../chats/select.js';
import { idOf } from '../messages/numbering.js';
import { send } from '../messages/send.js';

export const reply = {
  args: '[N] matn', help: '#N xabarga javob (N siz: oxirgi kelgan xabarga)',
  async run(arg) {
    if (needChat()) return;
    const m = arg.match(/^#?(\d+)\s+([\s\S]+)/);
    let id; let text;
    if (m) {
      id = idOf(parseInt(m[1], 10));
      if (!id) { note(`#${m[1]} raqamli xabar yo'q`); return; }
      text = m[2];
    } else { id = st.chat.lastIn; text = arg; }
    if (!id) { note("javob beriladigan xabar yo'q. davs -reply N matn"); return; }
    if (!text) { note('davs -reply N matn'); return; }
    await send(text, id);
  },
};
