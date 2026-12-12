import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { NewMessage } from 'telegram/events';
import { Logger } from 'telegram/extensions';
import { LogLevel } from 'telegram/extensions/Logger';
import { term } from './term.js';
import { store, isValidApiId, isValidApiHash } from './storage.js';
import { dialogName, shortTime, errText } from './format.js';

const VERSION = __APP_VERSION__;
// Build-time key (see build.mjs). When present, users log in with phone + code only.
const BUILT_IN = __TG_API_ID__ ? { apiId: __TG_API_ID__, apiHash: __TG_API_HASH__ } : null;
const PAGE = 20;

const state = {
  client: null,
  ready: false,   // logged in; the socket itself may still be down
  dialogs: [],
  cur: null,      // open dialog
  oldestId: 0,    // smallest message id printed for the open chat (/more)
  lastOwnId: 0,   // newest own message id in the open chat (/delete without ID)
  busy: false,
};

// Errors after which retrying the same login step is pointless.
const FATAL_LOGIN = /API_ID_INVALID|API_ID_PUBLISHED_FLOOD|AUTH_RESTART|PHONE_NUMBER_BANNED|FLOOD_WAIT/;
// A Telegram request that gets no answer in this time fails, so the input is freed again.
const REQ_TIMEOUT = 25000;

function withTimeout(promise, ms) {
  let t;
  const timer = new Promise((_, reject) => { t = setTimeout(() => reject(new Error('TIMEOUT')), ms); });
  return Promise.race([promise, timer]).finally(() => clearTimeout(t));
}

// ---------- connection ----------
// GramJS stops reconnecting after `connectionRetries` failed attempts and then
// leaves pending requests waiting forever. This watchdog notices that and
// connects again once the network is back.
let reconnecting = null;
function isOnline() { return !!(state.ready && state.client && state.client.connected); }
function ensureConnected() {
  if (!state.ready || !state.client || reconnecting) return reconnecting;
  const sender = state.client._sender;
  if (state.client.connected || (sender && sender.isConnecting)) return null;
  if (navigator.onLine === false) return null;
  reconnecting = state.client.connect()
    .catch(() => false)
    .finally(() => { reconnecting = null; refreshStatus(); });
  return reconnecting;
}
let lastOnline = false;
function watchConnection() {
  const tick = () => {
    ensureConnected();
    const on = isOnline();
    if (on !== lastOnline) {
      lastOnline = on;
      if (on) term.ok('ulanish tiklandi.'); else term.dim('ulanish uzildi, qayta ulanmoqda…');
      refreshStatus();
    }
  };
  setInterval(tick, 3000);
  window.addEventListener('online', tick);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
}

// ---------- status ----------
function unreadTotal() { return state.dialogs.reduce((a, d) => a + (d.unreadCount || 0), 0); }
function refreshStatus() {
  term.setStatus({ online: isOnline(), unread: unreadTotal(), chat: state.cur ? dialogName(state.cur, 16) : '', busy: state.busy });
}
function promptFor(d) { return d ? dialogName(d, 12).toLowerCase() + '>' : '>'; }

// ---------- dialogs ----------
async function loadDialogs() {
  state.dialogs = await state.client.getDialogs({ limit: 30 });
  refreshStatus();
}

function printDialogs(list) {
  term.sep();
  if (!list.length) term.dim('  (bo\'sh)');
  list.forEach((d) => {
    const i = state.dialogs.indexOf(d) + 1;
    const un = d.unreadCount ? '+' + d.unreadCount : '';
    const cells = [[String(i), 'ix'], [dialogName(d, 64), 'grow'], [un, 'un'], [shortTime(d.date), 'tm']];
    term.row(cells, d.unreadCount > 0, () => exec('/open ' + i));
  });
  term.sep();
  term.dim(`${unreadTotal()} unread / ${state.dialogs.length} chats`);
}

function sameChat(m, d) {
  return d && m.chatId != null && d.id != null && m.chatId.toString() === d.id.toString();
}

function showMsg(m) {
  term.msg(m, state.cur ? dialogName(state.cur) : '?');
  if (m.out && m.id > state.lastOwnId) state.lastOwnId = m.id;
}

function printMessages(msgs) {
  msgs.forEach((m) => {
    showMsg(m);
    if (!state.oldestId || m.id < state.oldestId) state.oldestId = m.id;
  });
}

async function deleteMessages(ids) {
  const label = ids.map((id) => '#' + id).join(' ');
  const a = (await term.ask(`${label} o'chirilsinmi? ha = hamma uchun, men = faqat menda`)).toLowerCase();
  term.setPrompt(promptFor(state.cur));
  if (a !== 'ha' && a !== 'men') { term.dim('bekor qilindi'); return; }
  await state.client.deleteMessages(state.cur.entity, ids, { revoke: a === 'ha' });
  term.markDeleted(ids);
  if (ids.includes(state.lastOwnId)) state.lastOwnId = 0;
  term.ok(`${label} o'chirildi` + (a === 'ha' ? '' : ' (faqat sizda)'));
}

async function openChat(i) {
  const d = state.dialogs[i - 1];
  if (!Number.isInteger(i) || !d) { term.dim("bunday chat yo'q. /chats"); return; }
  state.cur = d;
  state.oldestId = 0;
  state.lastOwnId = 0;
  term.resetDay();
  term.setPrompt(promptFor(d));
  term.acc(dialogName(d, 40));
  const msgs = await state.client.getMessages(d.entity, { limit: PAGE });
  printMessages([...msgs].reverse());
  if (!msgs.length) term.dim('  (xabar yo\'q)');
  try { await state.client.markAsRead(d.entity); } catch { /* not critical */ }
  d.unreadCount = 0;
  refreshStatus();
}

async function send(text, replyTo) {
  if (!state.cur) { term.dim('avval /open N'); return; }
  if (!text) return;
  const m = await state.client.sendMessage(state.cur.entity, { message: text, replyTo });
  showMsg(m);
}

// ---------- commands ----------
const needChat = () => { if (state.cur) return false; term.dim('avval /open N'); return true; };

const COMMANDS = {
  '/help': {
    help: 'yordam',
    run() {
      term.sep('buyruqlar');
      Object.entries(COMMANDS).forEach(([name, c]) => term.help(name + (c.args ? ' ' + c.args : ''), c.help));
      term.dim('oddiy matn ochiq chatga yuboriladi');
      term.sep();
    },
    offline: true,
  },
  '/chats': { help: "chatlar ro'yxati", async run() { await loadDialogs(); printDialogs(state.dialogs); } },
  '/unread': { help: "o'qilmaganlar", async run() { await loadDialogs(); printDialogs(state.dialogs.filter((d) => d.unreadCount)); } },
  '/open': {
    args: 'N', help: 'N-chatni ochish',
    async run(arg) { if (!state.dialogs.length) await loadDialogs(); await openChat(parseInt(arg, 10)); },
  },
  '/back': {
    help: 'chatdan chiqish',
    run() { state.cur = null; term.setPrompt('>'); refreshStatus(); term.dim('chat yopildi'); },
  },
  '/send': { args: 'matn', help: 'xabar yuborish', run: (arg) => send(arg) },
  '/reply': {
    args: 'ID matn', help: '#ID xabarga javob',
    async run(arg) {
      const m = arg.match(/^#?(\d+)\s+([\s\S]+)/);
      if (!m) { term.dim('/reply ID matn'); return; }
      await send(m[2], parseInt(m[1], 10));
    },
  },
  '/delete': {
    args: '[ID...]', help: "xabarni o'chirish (ID siz: oxirgi xabaringiz)",
    async run(arg) {
      if (needChat()) return;
      let ids = (arg.match(/\d+/g) || []).map(Number);
      if (!ids.length) {
        if (!state.lastOwnId) { term.dim("o'chirish uchun xabaringiz yo'q. /delete ID yoki xabarni bosing"); return; }
        ids = [state.lastOwnId];
      }
      await deleteMessages(ids.slice(0, 100));
    },
  },
  '/search': {
    args: "so'z", help: 'chatda qidirish',
    async run(arg) {
      if (needChat()) return;
      if (!arg) { term.dim("/search so'z"); return; }
      const r = await state.client.getMessages(state.cur.entity, { search: arg, limit: PAGE });
      term.sep(`qidiruv: ${arg}`); term.resetDay();
      [...r].reverse().forEach((m) => term.msg(m, dialogName(state.cur)));
      term.dim(`${r.length} ta topildi`);
    },
  },
  '/more': {
    help: 'eskiroq xabarlar',
    async run() {
      if (needChat()) return;
      const r = await state.client.getMessages(state.cur.entity, { limit: PAGE, offsetId: state.oldestId || 0 });
      if (!r.length) { term.dim('boshqa xabar yo\'q'); return; }
      term.sep('eskiroq'); term.resetDay();
      printMessages([...r].reverse());
    },
  },
  '/clear': { help: 'ekranni tozalash', run() { term.clear(); }, offline: true },
  '/logout': {
    help: 'akkauntdan chiqish',
    async run() {
      try { await state.client.invoke(new Api.auth.LogOut()); } catch { /* session may be dead already */ }
      await shutdown();
      store.clearSession();
      term.ok('chiqildi.');
      setTimeout(() => location.reload(), 800);
    },
  },
  '/reset': {
    help: BUILT_IN ? "sessiyani o'chirib, qaytadan kirish" : "kalitlar va sessiyani o'chirish",
    offline: true,
    async run() {
      const what = BUILT_IN ? 'sessiya' : 'api_id, api_hash va sessiya';
      const a = await term.ask(`${what} o'chadi. "ha" deb yozing`);
      term.setPrompt(promptFor(state.cur));
      if (a.toLowerCase() !== 'ha') { term.dim('bekor qilindi'); return; }
      if (isOnline()) { try { await state.client.invoke(new Api.auth.LogOut()); } catch { /* ignore */ } }
      await shutdown();
      store.clearAll();
      term.ok("o'chirildi.");
      setTimeout(() => location.reload(), 800);
    },
  },
};

async function exec(input) {
  if (state.busy) { term.dim('kuting…'); return; }
  term.line(`${term.prompt()} ${input}`, 'd echo');
  const name = input.split(/\s+/)[0];
  const isCmd = input.startsWith('/');
  const cmd = isCmd ? COMMANDS[name.toLowerCase()] : null;
  if (isCmd && !cmd) { term.dim("noma'lum buyruq. /help"); return; }
  if (!state.ready && !(cmd && cmd.offline)) { term.dim('ulanmagan. /reset yoki ilovani qayta oching'); return; }
  if (!isOnline() && !(cmd && cmd.offline)) {
    ensureConnected();
    term.dim("tarmoq yo'q, qayta ulanmoqda… birozdan keyin qayta urinib ko'ring");
    return;
  }
  state.busy = true; refreshStatus();
  try {
    if (isCmd) await cmd.run(input.slice(name.length).trim());
    else await send(input);
  } catch (e) {
    if (e && e.message === 'TIMEOUT') {
      term.err("javob kelmadi. Tarmoqni tekshiring; ulanish tiklanganda buyruq bajarilishi mumkin.");
      ensureConnected();
    } else term.err(errText(e));
  } finally {
    state.busy = false; refreshStatus();
  }
}

// ---------- login ----------
async function askCreds() {
  term.dim('my.telegram.org > API development tools dan');
  term.dim('api_id va api_hash ni kiriting. Ular faqat shu qurilmada saqlanadi.');
  let apiId;
  for (;;) {
    apiId = parseInt(await term.ask('api_id', { mode: 'numeric' }), 10);
    if (isValidApiId(apiId)) break;
    term.err("api_id faqat raqamlardan iborat bo'lishi kerak");
  }
  let apiHash;
  for (;;) {
    apiHash = (await term.ask('api_hash', { secret: true })).toLowerCase();
    if (isValidApiHash(apiHash)) break;
    term.err('api_hash 32 ta hex belgidan iborat bo\'lishi kerak');
  }
  return { apiId, apiHash };
}

async function shutdown() {
  state.ready = false;
  if (state.client) { try { await state.client.destroy(); } catch { /* ignore */ } }
  state.client = null;
  refreshStatus();
}

function onNewMessage(ev) {
  const m = ev.message;
  if (sameChat(m, state.cur)) {
    showMsg(m);
    state.client.markAsRead(state.cur.entity).catch(() => {});
    return;
  }
  if (m.out) return;
  const d = state.dialogs.find((x) => sameChat(m, x));
  if (d) d.unreadCount = (d.unreadCount || 0) + 1;
  refreshStatus();
}

async function main() {
  term.onSubmit(exec);
  term.onMessageAction((action, id) => {
    if (action === 'reply') term.setInput(`/reply ${id} `);
    if (action === 'delete') exec(`/delete ${id}`);
  });
  refreshStatus();
  term.acc(`terminalgram ${VERSION}`);
  term.dim('Telegram terminal klient. /help');

  const creds = BUILT_IN || store.getCreds() || await askCreds();
  if (!store.getSession()) term.dim('Kirish: telefon raqamingiz va Telegram yuborgan kod.');

  const logger = new Logger(LogLevel.ERROR);
  state.client = new TelegramClient(new StringSession(store.getSession()), creds.apiId, creds.apiHash, {
    connectionRetries: 5,
    useWSS: true,
    deviceModel: 'terminalgram',
    systemVersion: (navigator.userAgent.match(/Android [\d.]+/) || ['web'])[0],
    appVersion: VERSION,
    baseLogger: logger,
  });

  term.dim('ulanmoqda…');
  let fatal = null;
  await state.client.start({
    phoneNumber: () => term.ask('telefon (+998...)', { mode: 'tel' }),
    phoneCode: () => term.ask('Telegram kodi', { mode: 'numeric' }),
    password: (hint) => term.ask('2FA parol' + (hint ? ` (${hint})` : ''), { secret: true }),
    onError: async (e) => {
      const msg = errText(e);
      term.err(msg);
      if (FATAL_LOGIN.test(msg)) { fatal = e; return true; }
      return false; // retry this step (wrong code, wrong password, etc.)
    },
  });
  if (fatal) throw fatal;

  // Persist only after a successful login, so wrong keys never get stuck in storage.
  if (!BUILT_IN) store.saveCreds(creds);
  store.saveSession(state.client.session.save());
  // Every GramJS call (getDialogs, sendMessage, ...) goes through invoke. Without a
  // time limit a request sent while the network is down never settles.
  const invoke = state.client.invoke.bind(state.client);
  state.client.invoke = (req, ...rest) => withTimeout(invoke(req, ...rest), REQ_TIMEOUT);
  state.ready = true;
  lastOnline = isOnline();
  watchConnection();
  term.setPrompt('>');
  state.client.addEventHandler(onNewMessage, new NewMessage({}));
  term.ok('ulandi.');
  await exec('/chats');
}

main().catch(async (e) => {
  term.err(errText(e));
  const keyBroken = /API_ID_INVALID|API_ID_PUBLISHED_FLOOD/.test(errText(e));
  if (keyBroken && BUILT_IN) term.dim("ilova kaliti ishlamayapti. Yangi versiyani o'rnating.");
  else if (keyBroken) { store.clearAll(); term.dim("api_id/api_hash noto'g'ri — o'chirildi. Ilovani qayta oching."); }
  else if (/AUTH_KEY_UNREGISTERED|SESSION_REVOKED/.test(errText(e))) { store.clearSession(); term.dim('sessiya tugagan. Ilovani qayta oching va qaytadan kiring.'); }
  else term.dim('qayta urinish uchun ilovani qayta oching, kalitlarni almashtirish uchun /reset');
  term.setPrompt('>');
  state.ready = false;
  refreshStatus();
});
