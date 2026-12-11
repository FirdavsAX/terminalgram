import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { NewMessage } from 'telegram/events';

const $ = (id) => document.getElementById(id);
const out = $('out'), inp = $('inp'), prm = $('prm'), form = $('form'), stat = $('stat');
const LS = {
  get: (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  del: (k) => { try { localStorage.removeItem(k); } catch {} },
};

let client = null, dialogs = [], cur = null, pending = null, busy = false, unreadTotal = 0;

// ---------- output ----------
function line(text, cls) {
  const d = document.createElement('div');
  d.className = 'ln' + (cls ? ' ' + cls : '');
  d.textContent = text;
  out.appendChild(d);
  out.scrollTop = out.scrollHeight;
  return d;
}
const dim = (t) => line(t, 'd');
const acc = (t) => line(t, 'a');
const sep = () => dim('-'.repeat(44));
function setPrompt(t) { prm.textContent = t; }
function setStat() { stat.textContent = `terminalgram 0.1 | ${client ? 'connected' : 'offline'} | ${unreadTotal} unread`; }

// ---------- input ----------
function ask(label, secret = false) {
  setPrompt(label + '>');
  inp.type = secret ? 'password' : 'text';
  inp.inputMode = secret ? 'text' : (/raqam|code|kod|id/i.test(label) ? 'numeric' : 'text');
  inp.focus();
  return new Promise((res) => { pending = res; });
}
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const v = inp.value.trim();
  inp.value = '';
  if (pending) {
    const r = pending; pending = null; inp.type = 'text'; inp.inputMode = 'text';
    r(v);
    return;
  }
  if (!v) return;
  line(`${prm.textContent} ${v}`, 'd');
  run(v).catch((err) => line('xato: ' + (err.errorMessage || err.message || err), 'err'));
});
document.querySelectorAll('[data-cmd]').forEach((b) => b.addEventListener('click', () => {
  const c = b.getAttribute('data-cmd');
  if (pending) { inp.focus(); return; }
  inp.value = c; form.requestSubmit();
}));

// ---------- helpers ----------
const two = (n) => String(n).padStart(2, '0');
function fmtTime(sec) {
  const d = new Date(sec * 1000), n = new Date();
  if (d.toDateString() === n.toDateString()) return `${two(d.getHours())}:${two(d.getMinutes())}`;
  return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
}
function dialogName(d) { return (d.title || d.name || '?').slice(0, 20); }
function mediaTag(m) {
  if (m.photo) return '[rasm]';
  if (m.video) return '[video]';
  if (m.voice) return '[ovozli]';
  if (m.sticker) return '[stiker]';
  if (m.document) return '[fayl]';
  if (m.media) return '[media]';
  return '';
}
function msgText(m) {
  const tag = mediaTag(m);
  const t = m.message || '';
  return (tag ? tag + (t ? ' ' : '') : '') + t || '[xabar]';
}
function who(m) {
  if (m.out) return 'you';
  const s = m.sender;
  return (s && (s.firstName || s.title || s.username)) || (cur ? dialogName(cur) : '?');
}
function printMsg(m) {
  const d = new Date(m.date * 1000);
  const l = line(`${two(d.getHours())}:${two(d.getMinutes())} ${who(m)} #${m.id}\n${msgText(m)}`, 'msg' + (m.out ? '' : ' in'));
  return l;
}
async function loadDialogs() {
  dialogs = await client.getDialogs({ limit: 30 });
  unreadTotal = dialogs.reduce((a, d) => a + (d.unreadCount || 0), 0);
  setStat();
}
function printDialogs(list) {
  sep();
  list.forEach((d) => {
    const i = dialogs.indexOf(d) + 1;
    const un = d.unreadCount ? ('+' + d.unreadCount) : '';
    const l = line(`${String(i).padStart(2)} ${dialogName(d).padEnd(20)}${un.padStart(4)} ${fmtTime(d.date).padStart(6)}`, 'row' + (d.unreadCount ? ' a' : ''));
    l.addEventListener('click', () => { inp.value = '/open ' + i; form.requestSubmit(); });
  });
  sep();
  dim(`${unreadTotal} unread / ${dialogs.length} chats`);
}

// ---------- commands ----------
const HELP = [
  ['/chats', "chatlar ro'yxati"], ['/open N', 'N-chatni ochish'], ['/unread', "o'qilmaganlar"],
  ['/search so\'z', 'joriy chatda qidirish'], ['/reply ID matn', 'xabarga javob'],
  ['/send matn', 'yozish (oddiy matn ham yuboriladi)'], ['/more', 'eskiroq xabarlar'], ['/logout', 'chiqish'],
];
async function openChat(i) {
  const d = dialogs[i - 1];
  if (!d) return dim('bunday chat yo\'q. /chats');
  cur = d;
  setPrompt(dialogName(d).toLowerCase().slice(0, 10) + '>');
  acc(dialogName(d));
  sep();
  const msgs = await client.getMessages(d.entity, { limit: 20 });
  msgs.reverse().forEach(printMsg);
  try { await client.markAsRead(d.entity); d.dialog.unreadCount = 0; } catch {}
  d.unreadCount = 0; unreadTotal = dialogs.reduce((a, x) => a + (x.unreadCount || 0), 0); setStat();
}
async function run(v) {
  if (busy) return; busy = true;
  try {
    if (!v.startsWith('/')) { return await send(v); }
    const [cmd, ...rest] = v.split(' ');
    const arg = rest.join(' ').trim();
    switch (cmd) {
      case '/help': sep(); HELP.forEach(([c, t]) => { acc(c); dim('  ' + t); }); sep(); break;
      case '/chats': await loadDialogs(); printDialogs(dialogs); break;
      case '/unread': await loadDialogs(); printDialogs(dialogs.filter((d) => d.unreadCount)); break;
      case '/open': if (!dialogs.length) await loadDialogs(); await openChat(parseInt(arg, 10)); break;
      case '/send': await send(arg); break;
      case '/reply': {
        const m = arg.match(/^(\d+)\s+([\s\S]+)/);
        if (!m) { dim('/reply ID matn'); break; }
        await send(m[2], parseInt(m[1], 10)); break;
      }
      case '/search': {
        if (!cur) { dim('avval /open N'); break; }
        const r = await client.getMessages(cur.entity, { search: arg, limit: 10 });
        sep(); r.reverse().forEach(printMsg); dim(`${r.length} ta topildi`); break;
      }
      case '/more': {
        if (!cur) { dim('avval /open N'); break; }
        const first = out.querySelector('.msg');
        const ids = [...out.querySelectorAll('.msg')].map((x) => +x.textContent.match(/#(\d+)/)[1]);
        const minId = Math.min(...ids);
        const r = await client.getMessages(cur.entity, { limit: 20, offsetId: minId });
        sep(); r.reverse().forEach(printMsg); break;
      }
      case '/logout': try { await client.invoke(new (await import('telegram')).Api.auth.LogOut()); } catch {}
        LS.del('tg_session'); line('chiqildi. Sahifani qayta oching.', 'a'); client = null; setStat(); break;
      default: dim("noma'lum buyruq. /help");
    }
  } finally { busy = false; }
}
async function send(text, replyTo) {
  if (!cur) return dim('avval /open N');
  if (!text) return;
  const m = await client.sendMessage(cur.entity, { message: text, replyTo });
  printMsg(m);
}

// ---------- start / login ----------
async function main() {
  setStat();
  acc('terminalgram 0.1');
  dim('Telegram terminal klient');
  let apiId = parseInt(LS.get('tg_api_id'), 10), apiHash = LS.get('tg_api_hash');
  if (!apiId || !apiHash) {
    dim('my.telegram.org dan olgan kalitlaringizni kiriting.');
    dim('Ular faqat shu telefonda saqlanadi.');
    apiId = parseInt(await ask('api_id'), 10);
    apiHash = await ask('api_hash', true);
    LS.set('tg_api_id', String(apiId)); LS.set('tg_api_hash', apiHash);
  }
  client = new TelegramClient(new StringSession(LS.get('tg_session')), apiId, apiHash, { connectionRetries: 5, useWSS: true });
  await client.start({
    phoneNumber: () => ask('telefon raqam (+998...)'),
    phoneCode: () => ask('Telegram kodi'),
    password: () => ask('2FA parol', true),
    onError: (e) => { line('xato: ' + (e.errorMessage || e.message), 'err'); return true; },
  });
  LS.set('tg_session', client.session.save());
  setStat(); setPrompt('>');
  client.addEventHandler((ev) => {
    const m = ev.message;
    if (cur && m.chatId && cur.id && m.chatId.toString() === cur.id.toString()) { printMsg(m); client.markAsRead(cur.entity).catch(() => {}); }
    else { unreadTotal++; setStat(); }
  }, new NewMessage({}));
  await loadDialogs();
  dim('ulandi. /chats yoki /help');
  await run('/chats');
}
main().catch((e) => line('xato: ' + (e.errorMessage || e.message || e), 'err'));
