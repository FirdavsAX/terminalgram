// Command registry. One file per command (session.js groups the tiny account commands).
// To add a command: create commands/<name>.js exporting { help, args?, local?, run(arg) } and list it here.
// local: true  -> runs without the lock and without the network (-help, -version, -clear, -back).
import { note } from '../ui.js';
import { st } from '../state/session.js';
import { printHelp } from './help.js';
import { chats } from './chats.js';
import { unread } from './unread.js';
import { open } from './open.js';
import { send } from './send.js';
import { reply } from './reply.js';
import { del } from './delete.js';
import { download } from './download.js';
import { upload } from './upload.js';
import { search } from './search.js';
import { more } from './more.js';
import { back, clear, version, logout, reset, exit } from './account.js';
import { send as sendText } from '../messages/send.js';

export const COMMANDS = {
  help: { help: 'yordam', local: true, run() { printHelp(COMMANDS); } },
  chats, unread, open, send, reply, upload, delete: del, download, search, more, back, clear, version, logout, reset, exit,
};

/** Splits "-open 1" / "/open 1" / "open 1" into { name, arg }; null for plain text. */
export function parseCommand(input, { bare = false } = {}) {
  const m = input.match(/^[-/]{1,2}([a-zA-Z]+)(?:\s+([\s\S]*))?$/) || (bare ? input.match(/^([a-zA-Z]+)(?:\s+([\s\S]*))?$/) : null);
  if (!m) return null;
  const name = m[1].toLowerCase();
  if (bare && !COMMANDS[name] && !/^[-/]/.test(input)) return null;
  return { name, arg: (m[2] || '').trim() };
}

export async function runCommand(name, arg) {
  const cmd = COMMANDS[name];
  if (!cmd) { note(`noma'lum buyruq: ${name}. davs -help`); return false; }
  await cmd.run(arg);
  return true;
}

/** Plain text in the REPL goes to the open chat. */
export async function runText(text) {
  if (!st.chat) { note('avval davs -open N'); return; }
  await sendText(text);
}
