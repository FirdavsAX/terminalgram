import { download as run } from '../messages/download.js';

export const download = {
  args: 'N... [--dir papka] [-y]', help: 'rasm/video/faylni #N bo\'yicha yuklab olish (N-M oraliq ham bo\'ladi)',
  run: (arg) => run(arg),
};
