// davs entry logic: terminalgram for the Windows terminal.
//   davs                  interactive mode (repl.js)
//   davs -open 1          one command, then exit
//   davs -send 4 Salom
import { errText } from './format.js';
import { acquireLock } from './store.js';
import { note, err } from './ui.js';
import { shutdown } from './client/connect.js';
import { COMMANDS, parseCommand, runCommand } from './commands/index.js';
import { explain } from './errors.js';
import { repl } from './repl.js';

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

export async function main() {
  // GramJS reports some background network errors (for example TIMEOUT in its update loop) as
  // unhandled rejections; they must not kill a running session.
  process.on('unhandledRejection', (e) => { if (!/TIMEOUT|CONNECTION|Not connected/i.test(errText(e))) note(`xato: ${errText(e)}`); });
  process.on('SIGINT', () => { shutdown().finally(() => process.exit(130)); });
  try {
    const argv = process.argv.slice(2);
    const code = argv.length ? await oneShot(argv) : await repl();
    // Let piped output drain before exiting (process.exit could cut it off).
    process.stdout.write('', () => process.stderr.write('', () => process.exit(code)));
  } catch (e) { err(errText(e)); process.exit(1); }
}
