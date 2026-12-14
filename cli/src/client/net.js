import { NET_TIMEOUT } from '../config.js';

export class NetTimeout extends Error {}

/** Races a network promise against NET_TIMEOUT so a dead connection never hangs a command. */
export function net(p) {
  let t;
  const timer = new Promise((_, rej) => { t = setTimeout(() => rej(new NetTimeout("tarmoq javob bermadi. Aloqani tekshirib, qayta urinib ko'ring")), NET_TIMEOUT); });
  return Promise.race([p, timer]).finally(() => clearTimeout(t));
}
