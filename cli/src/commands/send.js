import { note } from '../ui.js';
import { selectChat } from '../chats/select.js';
import { send as sendText, bodyOr, primeChat } from '../messages/send.js';

export const send = {
  args: '[N] matn', help: 'yuborish: N bilan N-chatga, N siz ochiq chatga',
  async run(arg) {
    const lit = arg.match(/^--\s+([\s\S]*)$/);          // "-send -- 2 dona": literal text to the open chat
    if (lit) { await sendText(await bodyOr(lit[1])); return; }
    const m = arg.match(/^(\d+)(?:\s+([\s\S]*))?$/);
    if (m) {
      const body = await bodyOr(m[2] || '');
      if (!body) { note('davs -send N matn'); return; }
      // Chat N: load its recent messages silently so #N numbers match what the user can see.
      if (!(await selectChat(parseInt(m[1], 10)))) return;
      await primeChat();
      await sendText(body);
    } else await sendText(await bodyOr(arg));
  },
};
