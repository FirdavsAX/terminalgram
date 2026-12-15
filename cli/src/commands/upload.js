import { note } from '../ui.js';
import { selectChat } from '../chats/select.js';
import { primeChat } from '../messages/send.js';
import { upload as run } from '../messages/upload.js';

export const upload = {
  args: '[N] [-g] fayl [izoh]', help: "fayl yuborish: N bilan N-chatga, N siz ochiq chatga (-g: rasm/video sifatida)",
  async run(arg) {
    // "-upload 2 a.pdf": a leading number picks the chat, but only when a path follows it.
    const m = arg.match(/^(\d+)\s+([\s\S]+)$/);
    if (m) {
      if (!(await selectChat(parseInt(m[1], 10)))) return;
      await primeChat();
      await run(m[2]);
    } else if (arg.trim()) await run(arg);
    else note('davs -upload [N] [-g] fayl [izoh]');
  },
};
