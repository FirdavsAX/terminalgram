// Terminal UI: output log, prompt, input. All text goes through textContent (no innerHTML).
import { hhmm, dayKey, dayLabel, msgText, senderName } from './format.js';

const $ = (id) => document.getElementById(id);
const out = $('out'), inp = $('inp'), prm = $('prm'), form = $('form'), stat = $('stat');

let pending = null;   // resolver of an active ask()
let lastDay = '';     // last printed day separator
let onAction = null;  // (action, id) => void, set by onMessageAction()
let openBar = null;   // currently shown action bar under a message

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function append(node) {
  out.appendChild(node);
  out.scrollTop = out.scrollHeight;
  // Keep the DOM small on long sessions.
  while (out.childElementCount > 1500) out.firstElementChild.remove();
  return node;
}

export const term = {
  line(text, cls) { return append(el('div', 'ln' + (cls ? ' ' + cls : ''), text)); },
  dim(t) { return term.line(t, 'd'); },
  acc(t) { return term.line(t, 'a'); },
  ok(t) { return term.line(t, 'ok'); },
  err(t) { return term.line('xato: ' + t, 'err'); },
  // Dashes run past any screen width; CSS clips them at the edge, so no sideways scroll.
  sep(label = '') {
    const t = (label ? `-- ${label} ` : '') + '-'.repeat(240);
    return term.line(t, 'd sep');
  },

  /** /help line: command column + description (wraps on narrow screens). */
  help(cmd, text) {
    const n = el('div', 'hl');
    n.append(el('span', 'c', cmd), el('span', 't', text));
    return append(n);
  },
  clear() { out.textContent = ''; lastDay = ''; },
  resetDay() { lastDay = ''; },

  msg(m, fallbackName) {
    const day = dayKey(m.date);
    if (day !== lastDay) { lastDay = day; term.sep(dayLabel(m.date)); }
    const row = el('div', 'ln msg' + (m.out ? ' out' : ''));
    row.dataset.id = String(m.id);
    const head = el('div', 'mh');
    head.append(el('span', 'd', hhmm(m.date) + ' '), el('span', m.out ? 'me' : 'nm', senderName(m, fallbackName)), el('span', 'd', ' #' + m.id));
    const replyId = m.replyTo && m.replyTo.replyToMsgId;
    if (replyId) head.append(el('span', 'd', ' ↳#' + replyId));
    row.append(head, el('div', 'mb', msgText(m)));
    row.tabIndex = 0;
    row.title = 'bosing: javob / o\'chirish';
    const toggle = () => term.toggleActions(row, m.id);
    row.addEventListener('click', (e) => { if (!e.target.closest('.acts')) toggle(); });
    row.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === row) toggle(); });
    return append(row);
  },

  /** Tap a message -> small action bar under it: reply / delete / cancel. */
  toggleActions(row, id) {
    const had = openBar && openBar.parentElement === row;
    if (openBar) { openBar.remove(); openBar = null; }
    if (had || row.classList.contains('del')) return;
    const bar = el('div', 'acts');
    const btn = (label, action, cls) => {
      const b = el('button', cls, label);
      b.type = 'button';
      b.addEventListener('click', () => { bar.remove(); openBar = null; if (action && onAction) onAction(action, id); });
      return b;
    };
    bar.append(btn('↩ javob', 'reply'), btn("✕ o'chirish", 'delete', 'danger'), btn('bekor', null, 'd'));
    row.append(bar);
    openBar = bar;
  },

  onMessageAction(fn) { onAction = fn; },

  markDeleted(ids) {
    ids.forEach((id) => out.querySelectorAll(`.msg[data-id="${Number(id)}"]`).forEach((row) => {
      row.classList.add('del');
      const body = row.querySelector('.mb');
      if (body) body.textContent = "[o'chirildi]";
      const bar = row.querySelector('.acts'); if (bar) bar.remove();
    }));
  },

  setInput(text) { inp.value = text; inp.focus(); inp.setSelectionRange(text.length, text.length); },

  /** Tappable row. `cells` is a string or a list of [text, class]; class "grow" takes the free width. */
  row(cells, highlight, onClick) {
    const n = el('div', 'ln row' + (highlight ? ' a' : ''));
    if (typeof cells === 'string') n.textContent = cells;
    else cells.forEach(([t, cls]) => n.append(el('span', cls, t)));
    n.tabIndex = 0;
    n.setAttribute('role', 'button');
    n.addEventListener('click', onClick);
    n.addEventListener('keydown', (e) => { if (e.key === 'Enter') onClick(); });
    return append(n);
  },

  setPrompt(t) { prm.textContent = t; },
  prompt() { return prm.textContent; },
  setStatus({ online, unread, chat, busy }) {
    stat.textContent = '';
    stat.append(
      el('span', online ? 'on' : 'off', online ? '●' : '○'),
      el('span', null, ' terminalgram'),
      el('span', 'd', ` | ${online ? 'online' : 'offline'} | `),
      el('span', unread ? 'a' : 'd', `${unread} unread`),
      el('span', 'd', chat ? ` | ${chat}` : ''),
      el('span', 'd', busy ? ' | …' : ''),
    );
  },

  ask(label, { secret = false, mode = 'text' } = {}) {
    term.setPrompt(label + '>');
    inp.type = secret ? 'password' : 'text';
    inp.inputMode = mode;
    inp.focus();
    return new Promise((res) => { pending = res; });
  },

  /** Wires the form; onCommand(text) is called for every non-prompt submit. */
  onSubmit(onCommand) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = inp.value.trim();
      inp.value = '';
      if (pending) {
        const r = pending; pending = null;
        inp.type = 'text'; inp.inputMode = 'text';
        r(v);
        return;
      }
      if (v) onCommand(v);
    });
    document.querySelectorAll('[data-cmd]').forEach((b) => b.addEventListener('click', () => {
      if (pending) { inp.focus(); return; }
      onCommand(b.getAttribute('data-cmd'));
    }));
  },
};
