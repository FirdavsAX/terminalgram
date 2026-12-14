// Sending text, plus loading a chat's recent messages silently so #N numbers match the screen.
import { MAX_MSG, PAGE } from '../config.js';
import { note } from '../ui.js';
import { net } from '../client/net.js';
import { connect } from '../client/connect.js';
import { st } from '../state/session.js';
import { needChat, entityOf } from '../chats/select.js';
import { track } from './numbering.js';
import { remember, showMsgs } from './render.js';

/** Splits text into pieces Telegram accepts, preferring line and word boundaries. */
export function chunks(text) {
  const out = [];
  let rest = text;
  while (rest.length > MAX_MSG) {
    let cut = rest.lastIndexOf('\n', MAX_MSG);
    if (cut < MAX_MSG / 2) cut = rest.lastIndexOf(' ', MAX_MSG);
    if (cut < MAX_MSG / 2) cut = MAX_MSG;
    const c = rest.charCodeAt(cut - 1);
    if (c >= 0xd800 && c <= 0xdbff) cut--;   // never cut a surrogate pair in half
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^\s+/, '');
  }
  if (rest) out.push(rest);
  return out;
}

/** Text from stdin (echo Salom | davs -send 4), so that & | < > % need no quoting in cmd. */
function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    let t;
    const finish = () => { clearTimeout(t); process.stdin.pause(); resolve(data.replace(/\s+$/, '')); };
    t = setTimeout(finish, 2500);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => { data += c; clearTimeout(t); t = setTimeout(finish, 2500); });
    process.stdin.on('end', finish);
    process.stdin.on('error', finish);
  });
}

export const bodyOr = async (text) => (text || st.repl || process.stdin.isTTY ? text : readStdin());

export async function send(text, replyTo) {
  if (needChat() || !text) return;
  const client = await connect();
  const entity = await entityOf();
  if (!st.repl) note(`→ ${st.chat.name}`);   // one-shot calls show who gets the message
  let reply = replyTo;
  for (const part of chunks(text)) {
    await showMsgs([await net(client.sendMessage(entity, { message: part, replyTo: reply }))]);
    reply = undefined;
  }
}

/** Loads the last PAGE messages of the (just selected) chat without printing, so #N numbers match the screen. */
export async function primeChat() {
  const msgs = await net((await connect()).getMessages(st.entity, { limit: PAGE }));
  const quiet = [...msgs].reverse();
  track(quiet); quiet.forEach(remember); quiet.forEach((x) => st.shown.add(x.id));
  st.chat.oldest = quiet.length ? quiet[0].id : 0;
  quiet.forEach((x) => { if (x.out) st.chat.lastOwn = Math.max(st.chat.lastOwn, x.id); else st.chat.lastIn = Math.max(st.chat.lastIn, x.id); });
}
