import { yellow, print, note, sep } from '../ui.js';

export function printHelp(commands) {
  sep('buyruqlar');
  for (const [n, c] of Object.entries(commands)) {
    if (n === 'exit') continue;
    print(`  ${yellow(('-' + n + (c.args ? ' ' + c.args : '')).padEnd(24))} ${c.help}`);
  }
  note('"/" ham ishlaydi (-open = /open). Oddiy matn (REPL ichida) ochiq chatga yuboriladi.');
  note('davs yolg\'iz yozilsa, interaktiv rejim ochiladi. Misol: davs -unread | davs -open 1 | davs -send 4 Salom | davs -download 3');
  sep();
}
