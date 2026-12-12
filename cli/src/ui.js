// Terminal output and prompts for davs. All Telegram text is passed through clean()/cleanBody()
// before it gets here, so no escape sequences from other people reach the terminal.
import readline from 'node:readline';

const color = !!process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (s) => (color ? `\x1b[${code}m${s}\x1b[0m` : String(s));
export const dim = paint('2');
export const bold = paint('1');
export const red = paint('31');
export const green = paint('32');
export const yellow = paint('33');
export const cyan = paint('36');

let rl = null;       // the REPL's readline interface, when running
let working = false;
let closed = false; // input ended (EOF) while a question was open
export const inputClosed = () => closed; // a command is running: do not redraw the prompt under it

export const setRepl = (r) => { rl = r; };
export const setWorking = (v) => { working = v; };

/** Prints a line. An incoming message while the user is typing redraws the prompt after it. */
export function print(s = '') {
  if (rl && !working && process.stdout.isTTY) {
    readline.clearLine(process.stdout, 0);
    readline.cursorTo(process.stdout, 0);
    console.log(s);
    rl.prompt(true);
  } else console.log(s);
}

export const say = (s) => print(s);
export const note = (s) => print(dim(s));
export const ok = (s) => print(green(s));
export const err = (s) => console.error(red(s));

export function sep(label = '') {
  const w = Math.min(process.stdout.columns || 60, 60);
  const text = label ? `── ${label} ` : '';
  print(dim(text + '─'.repeat(Math.max(0, w - text.length))));
}

/** Asks one question. secret: the typed text is not echoed. Resolves '' at end of input. */
export function ask(label, { secret = false } = {}) {
  const own = !rl;
  const iface = rl || readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
  const hide = secret && !!process.stdin.isTTY;
  return new Promise((resolve) => {
    let muted = false;
    const orig = iface._writeToOutput;
    const done = (a) => {
      iface._writeToOutput = orig;
      iface.off('close', onClose);
      if (hide) process.stdout.write('\n');
      if (own) iface.close();
      resolve(String(a).trim());
    };
    const onClose = () => { closed = true; done(''); };
    if (own) iface.once('close', onClose);
    if (hide) iface._writeToOutput = function (s) { if (!muted) orig.call(this, s); };
    iface.question(`${label}: `, done);
    muted = hide;
  });
}

/** One-line download progress (only on a real terminal). */
export function progress(text) {
  if (!process.stdout.isTTY) return;
  readline.clearLine(process.stdout, 0);
  readline.cursorTo(process.stdout, 0);
  process.stdout.write(dim(text));
}

export function endProgress() {
  if (!process.stdout.isTTY) return;
  readline.clearLine(process.stdout, 0);
  readline.cursorTo(process.stdout, 0);
}
