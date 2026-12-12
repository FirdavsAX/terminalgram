// Terminal UI: output log, prompt, input. All text goes through textContent (no innerHTML).
import { hhmm, dayKey, dayLabel, msgText, senderName, mediaInfo } from './format.js';

const $ = (id) => document.getElementById(id);
const out = $('out'), inp = $('inp'), prm = $('prm'), form = $('form'), stat = $('stat');

let pending = null;   // resolver of an active ask()
let lastDay = '';     // last printed day separator
let onAction = null;  // (action, id) => void, set by onMessageAction()
let openBar = null;   // currently shown action bar under a message

// Command history (↑/↓), in memory only: never stored, never includes ask() answers.
const HISTORY_MAX = 100;
const history = [];
let histPos = 0;      // history.length = "new line"
let draft = '';       // what was typed before browsing history

// Desktop / mouse devices: keep the cursor in the input. Not on touch phones,
// where focusing would pop the on-screen keyboard.
const finePointer = typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;
const keepFocus = () => { if (finePointer) inp.focus(); };

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function fillReply(rp, { who, text }) {
  rp.querySelector('.rt').textContent = text === undefined ? '…' : (who ? who + ': ' : '') + text;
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

  /**
   * no: short number of the message in the open chat (0 = none).
   * reply: { ref, no, who, text } of the message it answers; text undefined = still loading.
   */
  msg(m, fallbackName, { no = 0, reply = null } = {}) {
    const day = dayKey(m.date);
    if (day !== lastDay) { lastDay = day; term.sep(dayLabel(m.date)); }
    const row = el('div', 'ln msg' + (m.out ? ' out' : ''));
    row.dataset.id = String(m.id);
    const media = mediaInfo(m);
    if (media && media.canDownload) row.dataset.media = '1';
    const head = el('div', 'mh');
    head.append(el('span', 'd', hhmm(m.date) + ' '), el('span', m.out ? 'me' : 'nm', senderName(m, fallbackName)), el('span', 'd no', no ? ' #' + no : ''));
    row.append(head);
    if (reply) {
      const rp = el('div', 'rp');
      rp.dataset.ref = String(reply.ref);
      rp.append(el('span', null, '↳ '), el('span', 'rn', reply.no ? '#' + reply.no + ' ' : ''), el('span', 'rt'));
      fillReply(rp, reply);
      row.append(rp);
    }
    row.append(el('div', 'mb', msgText(m)));
    row.tabIndex = 0;
    row.title = row.dataset.media ? 'bosing: javob / yuklash / o\'chirish' : 'bosing: javob / o\'chirish';
    const toggle = () => term.toggleActions(row, m.id);
    row.addEventListener('click', (e) => { if (!e.target.closest('.acts')) toggle(); });
    row.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === row) toggle(); });
    return append(row);
  },

  /** Tap a message -> small action bar under it: reply / download (media) / delete / cancel. */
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
    bar.append(btn('↩ javob', 'reply'));
    if (row.dataset.media) bar.append(btn('⬇ yuklash', 'download'));
    bar.append(btn("✕ o'chirish", 'delete', 'danger'), btn('bekor', null, 'd'));
    row.append(bar);
    openBar = bar;
  },

  onMessageAction(fn) { onAction = fn; },

  /** Puts the quoted text into every "↳" line that points at message `ref`. */
  setReply(ref, reply) {
    out.querySelectorAll(`.rp[data-ref="${Number(ref)}"]`).forEach((rp) => fillReply(rp, reply));
  },

  /** Rewrites every short number on screen; numOf(realId) -> short number or 0. */
  renumber(numOf) {
    out.querySelectorAll('.msg').forEach((row) => {
      const no = numOf(Number(row.dataset.id));
      const s = row.querySelector('.mh .no');
      if (s) s.textContent = no ? ' #' + no : '';
    });
    out.querySelectorAll('.rp').forEach((rp) => {
      const no = numOf(Number(rp.dataset.ref));
      rp.querySelector('.rn').textContent = no ? '#' + no + ' ' : '';
    });
  },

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
  setStatus({ online, net, unread, chat, busy }) {
    stat.textContent = '';
    stat.append(
      el('span', online ? 'on' : 'off', online ? '●' : '○'),
      el('span', null, ' terminalgram'),
      el('span', 'd', ` | ${net || (online ? 'online' : 'offline')} | `),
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
      keepFocus();
      if (pending) {
        const r = pending; pending = null;
        inp.type = 'text'; inp.inputMode = 'text';
        r(v);
        return;
      }
      if (v) {
        if (history[history.length - 1] !== v) history.push(v);
        if (history.length > HISTORY_MAX) history.shift();
        histPos = history.length; draft = '';
        onCommand(v);
      }
    });
    document.querySelectorAll('[data-cmd]').forEach((b) => b.addEventListener('click', () => {
      if (pending) { inp.focus(); return; }
      onCommand(b.getAttribute('data-cmd'));
      keepFocus();
    }));

    // ↑/↓: previous commands (not while answering a prompt such as phone, code or password).
    inp.addEventListener('keydown', (e) => {
      if (pending || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      if (!history.length) return;
      e.preventDefault();
      if (histPos === history.length) draft = inp.value;
      histPos = e.key === 'ArrowUp' ? Math.max(0, histPos - 1) : Math.min(history.length, histPos + 1);
      const t = histPos === history.length ? draft : history[histPos];
      inp.value = t;
      inp.setSelectionRange(t.length, t.length);
    });

    if (finePointer) {
      // Typing anywhere goes to the input; clicks that are not text selection return focus to it.
      document.addEventListener('keydown', (e) => {
        if (e.target === inp || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key.length === 1 || e.key === 'Backspace') inp.focus();
      });
      document.addEventListener('click', (e) => {
        if (e.target.closest('.acts')) return;
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed) inp.focus();
      });
      inp.focus();
    }
  },
};
