// Interactive mode (`davs` without arguments): connect, show the chat list, then read lines until -exit.
import readline from 'node:readline';
import { VERSION } from './config.js';
import { errText, clean } from './format.js';
import { setRepl, setWorking, note, err, ok } from './ui.js';
import { acquireLock } from './store.js';
import { st } from './state/session.js';
import { connect, shutdown } from './client/connect.js';
import { COMMANDS, parseCommand, runCommand, runText } from './commands/index.js';
import { attachLiveMessages } from './messages/live.js';
import { explain } from './errors.js';

const promptText = () => (st.chat ? clean(st.chat.name).slice(0, 12).toLowerCase() + '>' : '>');

// Tab completes command names: -op<Tab> -> -open
function completer(line) {
  const m = line.match(/^([-/]{1,2})([a-zA-Z]*)$/);
  if (!m) return [[], line];
  return [Object.keys(COMMANDS).map((n) => m[1] + n).filter((n) => n.startsWith(line.toLowerCase())), line];
}

export async function repl() {
  acquireLock();
  st.repl = true;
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
