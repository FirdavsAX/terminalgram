import { openByArg } from '../messages/open.js';

export const open = {
  args: 'N | ism', help: 'N-chatni (yoki ismi bo\'yicha) ochish; argumentsiz: ochiq chatdagi yangi xabarlar',
  run: (arg) => openByArg(arg),
};
