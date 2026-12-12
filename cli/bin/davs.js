#!/usr/bin/env node
// davs: terminalgram for the Windows terminal.
//   davs                  interactive mode
//   davs -open 1          one command, then exit
//   davs -send 4 Salom
import readline from 'node:readline';
import {
  parseCommand, runCommand, runText, COMMANDS, enableRepl, attachLiveMessages, connect, shutdown,
  promptText, errText, store, clearState, keyBroken, sessionDead, VERSION,
} from '../src/core.js';
import { acquireLock } from '../src/store.js';
import { setRepl, setWorking, note, err, ok, dim, print } from '../src/ui.js';

function explain(e) {
  err(errText(e));
  if (keyBroken(e)) { store.clearAll(); note("api_id/api_hash noto'g'ri yoki ishlamayapti, o'chirildi. Qayta urinib ko'ring."); }
  else if (sessionDead(e)) { store.clearSession(); clearState(); note('sessiya tugagan. davs ni qayta ishga tushirib, qaytadan kiring.'); }
}

async function oneShot(argv) {
  const text = argv.join(' ');
  const c = parseCommand(text, { bare: true });
  if (!c) { err("buyruq kerak. Matn yuborish: davs -send [N] matn   (yordam: davs -help)"); return 2; }
  const cmd = COMMANDS[c.name];
  if (!cmd) { err(`noma'lum buyruq: ${c.name}. davs -help`); return 2; }
  if (cmd.local) { await runCommand(c.name, c.arg); return 0; }
  acquireLock();
  try { await runCommand(c.name, c.arg); return 0; }
  catch (e) { explain(e); return 1; }
  finally { await shutdown(); }
}

// Tab completes command names: -op<Tab> -> -open
function completer(line) {
  const m = line.match(/^([-/]{1,2})([a-zA-Z]*)$/);
  if (!m) return [[], line];
  return [Object.keys(COMMANDS).map((n) => m[1] + n).filter((n) => n.startsWith(line.toLowerCase())), line];
}

async function repl() {
  acquireLock();
  enableRepl();
  note(`davs ${VERSION}. Yordam: -help, chiqish: -exit`);
  try {
    await connect();
    ok('ulandi.');
    await runCommand('chats', '');
  } catch (e) { explain(e); await shutdown(); return 1; }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY, historySize: 100, completer });
  const setPrompt = () => rl.setPrompt(promptText() + ' ');
  setPrompt();
  setRepl(rl);
  await attachLiveMessages(() => { if (process.stdout.isTTY) rl.prompt(true); });
  rl.prompt();

  let queue = Promise.resolve();
  rl.on('line', (line) => {
    queue = queue.then(async () => {
      const input = line.trim();
      if (!input) { rl.prompt(); return; }
      setWorking(true);
      try {
        const c = parseCommand(input);
        if (c && c.name === 'exit') { rl.close(); return; }
        if (c) await runCommand(c.name, c.arg);
        else await runText(input);
      } catch (e) { err(errText(e)); }
      finally { setWorking(false); setPrompt(); rl.prompt(); }
    });
  });
  await new Promise((r) => rl.on('close', r));
  await queue.catch(() => {});
  await shutdown();
  return 0;
}

// GramJS reports some background network errors (for example TIMEOUT in its update loop) as
// unhandled rejections; they must not kill a running session.
process.on('unhandledRejection', (e) => { if (!/TIMEOUT|CONNECTION|Not connected/i.test(errText(e))) note(`xato: ${errText(e)}`); });
process.on('SIGINT', () => { shutdown().finally(() => process.exit(130)); });
async function main() {
  const argv = process.argv.slice(2);
  const code = argv.length ? await oneShot(argv) : await repl();
  // Let piped output drain before exiting (process.exit could cut it off).
  process.stdout.write('', () => process.stderr.write('', () => process.exit(code)));
}
main().catch((e) => { err(errText(e)); process.exit(1); });
