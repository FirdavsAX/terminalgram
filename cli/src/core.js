// davs core: Telegram client, state shared between runs, commands.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  dialogName, shortTime, hhmm, dayKey, dayLabel, errText, clean, msgText, senderName,
  mediaInfo, formatSize, extForMime, safeFileName,
} from './format.js';
import { store, encrypted, isValidApiId, isValidApiHash, loadState, saveState, clearState } from './store.js';
import { dim, bold, green, cyan, yellow, print, say, note, ok, err, sep, ask, progress, endProgress, inputClosed } from './ui.js';

// Set by cli/build.mjs for the single-file release build (the key comes from GitHub Secrets, never from git).
/* global __DAVS_VERSION__, __TG_API_ID__, __TG_API_HASH__ */
const VERSION = typeof __DAVS_VERSION__ !== 'undefined'
  ? __DAVS_VERSION__
  : JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
const BUILT_IN = typeof __TG_API_ID__ !== 'undefined' && __TG_API_ID__ ? { apiId: __TG_API_ID__, apiHash: __TG_API_HASH__ } : null;

// GramJS is loaded on demand (local commands like -help stay instant). Written as static
// import() calls so the bundler can include it. The packages are CommonJS without an exports map.
let gramMod = null;
async function gram() {
  if (gramMod) return gramMod;
  if (globalThis.__DAVS_TEST_GRAM__) return (gramMod = globalThis.__DAVS_TEST_GRAM__);   // test seam: fake client
  const pick = (m) => m.default ?? m;
  const t = pick(await import('telegram'));
  gramMod = {
    TelegramClient: t.TelegramClient,
    Api: t.Api,
    StringSession: pick(await import('telegram/sessions/index.js')).StringSession,
    Logger: pick(await import('telegram/extensions/index.js')).Logger,
    LogLevel: pick(await import('telegram/extensions/Logger.js')).LogLevel,
    NewMessage: pick(await import('telegram/events/index.js')).NewMessage,
  };
  return gramMod;
}
const PAGE = 20;
const NET_TIMEOUT = 20000;
const FATAL_LOGIN = /API_ID_INVALID|API_ID_PUBLISHED_FLOOD|AUTH_RESTART|PHONE_NUMBER_BANNED|FLOOD_WAIT/;

class NetTimeout extends Error {}
function net(p) {
  let t;
  const timer = new Promise((_, rej) => { t = setTimeout(() => rej(new NetTimeout("tarmoq javob bermadi. Aloqani tekshirib, qayta urinib ko'ring")), NET_TIMEOUT); });
  return Promise.race([p, timer]).finally(() => clearTimeout(t));
}

// ---------- state ----------
const saved = loadState();
const st = {
  client: null,
  repl: false,
  dialogs: saved.dialogs,   // [{ id, name, unread, date }] as numbered by the last /chats
  chat: saved.chat || null, // { id, name, ids, info, oldest, lastIn, lastOwn } for the open chat
  entity: null,             // resolved Telegram entity of the open chat (per process)
  shown: new Set(),
  day: '',
};
// Quoted-message snippets stay in memory only: state.json holds chat names and ids, never message text.
const persist = () => { try { saveState({ dialogs: st.dialogs, chat: st.chat && { ...st.chat, info: {} } }); } catch { /* not critical */ } };

// ---------- short message numbers ----------
const numOf = (id) => (st.chat ? st.chat.ids.indexOf(Number(id)) + 1 : 0);
const idOf = (n) => (st.chat && st.chat.ids[n - 1]) || 0;

function track(msgs) {
  const ids = st.chat.ids;
  let shifted = false;
  for (const { id } of msgs) {
    if (ids.includes(id)) continue;
    if (!ids.length || id > ids[ids.length - 1]) ids.push(id);
    else { ids.splice(ids.findIndex((x) => x > id), 0, id); shifted = true; }
  }
  return shifted;
}

function snippet(m) {
  const t = clean(msgText(m)).replace(/\s+/g, ' ').trim();
  return t.length > 40 ? t.slice(0, 40) + '…' : t;
}
const remember = (m) => { st.chat.info[m.id] = { who: senderName(m, st.chat.name), text: snippet(m) }; };

// ---------- client ----------
function envCreds() {
  const apiId = parseInt(process.env.TG_API_ID, 10);
  return isValidApiId(apiId) && isValidApiHash(process.env.TG_API_HASH) ? { apiId, apiHash: process.env.TG_API_HASH } : null;
}

async function askCreds() {
  note('my.telegram.org > API development tools dan api_id va api_hash ni kiriting.');
  note(encrypted() ? 'Ular faqat shu kompyuterda, Windows DPAPI bilan shifrlanib saqlanadi.' : 'Ular faqat shu kompyuterda saqlanadi.');
  let apiId;
  for (;;) {
    apiId = parseInt(await ask('api_id'), 10);
    if (inputClosed()) throw new Error('kiritish to\'xtadi. davs ni terminalda ishga tushiring');
    if (isValidApiId(apiId)) break;
    err("api_id faqat raqamlardan iborat bo'lishi kerak");
  }
  let apiHash;
  for (;;) {
    apiHash = (await ask('api_hash', { secret: true })).toLowerCase();
    if (inputClosed()) throw new Error('kiritish to\'xtadi');
    if (isValidApiHash(apiHash)) break;
    err("api_hash 32 ta hex belgidan iborat bo'lishi kerak");
  }
  return { apiId, apiHash };
}

export async function connect() {
  if (st.client) return st.client;
  const { TelegramClient, StringSession, Logger, LogLevel } = await gram();

  const fromEnv = envCreds();
  const creds = fromEnv || store.getCreds() || BUILT_IN || await askCreds();
  if (!store.getSession()) note('Kirish: telefon raqamingiz va Telegram yuborgan kod.');
  const client = new TelegramClient(new StringSession(store.getSession()), creds.apiId, creds.apiHash, {
    connectionRetries: st.repl ? Infinity : 5,
    deviceModel: 'terminalgram-cli',
    systemVersion: `Windows ${os.release()}`,
    appVersion: VERSION,
    baseLogger: new Logger(LogLevel.NONE),
  });
  let fatal = null;
  await client.start({
    phoneNumber: () => ask('telefon (+998...)'),
    phoneCode: () => ask('Telegram kodi'),
    password: (hint) => ask('2FA parol' + (hint ? ` (${hint})` : ''), { secret: true }),
    onError: async (e) => {
      const msg = errText(e);
      err(msg);
      if (FATAL_LOGIN.test(msg)) { fatal = e; return true; }
      return false;
    },
  });
  if (fatal) { try { await client.destroy(); } catch { /* ignore */ } throw fatal; }
  // Save only after a successful login, so wrong keys never get stuck in storage.
  if (!fromEnv && creds !== BUILT_IN) store.saveCreds(creds);
  const session = client.session.save();
  if (session !== store.getSession()) store.saveSession(session);   // each save costs one PowerShell run
  st.client = client;
  return client;
}

export async function shutdown() {
  const c = st.client;
  st.client = null;
  if (c) { try { await Promise.race([c.destroy(), new Promise((r) => setTimeout(r, 3000))]); } catch { /* ignore */ } }
}

// ---------- dialogs ----------
const sameId = (a, b) => a != null && b != null && String(a) === String(b);

async function liveDialogs() { return net((await connect()).getDialogs({ limit: 100 })); }

async function loadDialogs() {
  const list = await liveDialogs();
  st.dialogs = list.slice(0, 30).map((d) => ({ id: String(d.id), name: dialogName(d, 64), unread: d.unreadCount || 0, date: d.date || 0 }));
  persist();
  return list;
}

function printDialogs(list) {
  sep();
  if (!list.length) note("  (bo'sh)");
  const w = String(st.dialogs.length).length;
  for (const d of list) {
    const i = st.dialogs.indexOf(d) + 1;
    const un = d.unread ? '+' + d.unread : '';
    const line = ` ${String(i).padStart(w)} ${d.name.slice(0, 40).padEnd(24)} ${un.padStart(5)}  ${shortTime(d.date)}`;
    print(d.unread ? bold(line) : line);
  }
  sep();
  note(`${st.dialogs.reduce((a, d) => a + d.unread, 0)} ta o'qilmagan, ${st.dialogs.length} ta chat`);
}

/** Opens (selects) chat N of the last list; with `load` also fetches the last messages. */
async function selectChat(i) {
  if (!st.dialogs.length) await loadDialogs();
  const c = st.dialogs[i - 1];
  if (!Number.isInteger(i) || !c) { note("bunday chat yo'q. davs -chats"); return null; }
  const live = (await liveDialogs()).find((d) => sameId(d.id, c.id));
  if (!live) { note('chat topilmadi. davs -chats bilan ro\'yxatni yangilang'); return null; }
  st.entity = live.entity;
  st.chat = { id: c.id, name: c.name, ids: [], info: {}, oldest: 0, lastIn: 0, lastOwn: 0 };
  st.shown = new Set();
  st.day = '';
  c.unread = 0;
  return live;
}

async function entityOf() {
  if (st.entity) return st.entity;
  const live = (await liveDialogs()).find((d) => sameId(d.id, st.chat.id));
  if (!live) throw new Error("chat topilmadi. davs -open N bilan qayta oching");
  return (st.entity = live.entity);
}

/** "3" -> 3; "ali" -> the one chat whose name contains it; "" -> the open chat. 0 when none (explains why). */
async function resolveChat(arg) {
  if (/^\d+$/.test(arg)) return parseInt(arg, 10);
  if (!st.dialogs.length) await loadDialogs();
  if (!arg) {
    const i = st.chat ? st.dialogs.findIndex((d) => sameId(d.id, st.chat.id)) + 1 : 0;
    if (!i) note(st.chat ? 'chat ro\'yxatda yo\'q. davs -chats' : 'davs -open N  yoki  davs -open ism');
    return i;
  }
  const q = arg.toLowerCase();
  const hits = st.dialogs.map((d, k) => ({ d, n: k + 1 })).filter(({ d }) => d.name.toLowerCase().includes(q));
  if (hits.length === 1) return hits[0].n;
  if (!hits.length) note(`"${clean(arg)}" nomli chat yo'q. davs -chats`);
  else { note('bir nechta mos chat, raqamini yozing:'); hits.forEach(({ d, n }) => print(`  ${n} ${d.name}`)); }
  return 0;
}

const needChat = () => { if (st.chat) return false; note('avval davs -open N'); return true; };

// ---------- printing messages ----------
function render(m) {
  remember(m);
  const day = dayKey(m.date);
  if (day !== st.day) { st.day = day; print(dim(`── ${dayLabel(m.date)} ──`)); }
  const who = m.out ? green('you') : cyan(senderName(m, st.chat.name).toLowerCase());
  print(`${dim(hhmm(m.date))} ${who} ${dim('#' + numOf(m.id))}`);
  const ref = m.replyTo && m.replyTo.replyToMsgId;
  if (ref) {
    const i = st.chat.info[ref];
    const n = numOf(ref);
    print(dim(`  ↳ ${n ? '#' + n + ' ' : ''}${i ? `${i.who}: ${i.text}` : '[xabar]'}`));
  }
  print(msgText(m));
}

/** Prints messages (oldest first); quoted messages that are not loaded are fetched in one request. */
async function showMsgs(msgs) {
  const fresh = msgs.filter((m) => !st.shown.has(m.id));
  if (!fresh.length) return;
  const shifted = track(fresh);
  const need = [...new Set(fresh.map((m) => m.replyTo && m.replyTo.replyToMsgId).filter((id) => id && !st.chat.info[id]))];
  fresh.forEach(remember);
  if (need.length && st.client) {
    try {
      const r = await net(st.client.getMessages(await entityOf(), { ids: need }));
      [...r].filter(Boolean).forEach(remember);
    } catch { /* quote stays "[xabar]" */ }
  }
  for (const m of fresh) {
    st.shown.add(m.id);
    render(m);
    if (!st.chat.oldest || m.id < st.chat.oldest) st.chat.oldest = m.id;
    if (m.out && m.id > st.chat.lastOwn) st.chat.lastOwn = m.id;
    if (!m.out && m.id > st.chat.lastIn) st.chat.lastIn = m.id;
  }
  if (shifted) note("raqamlar vaqt bo'yicha yangilandi: #1 eng eski xabar");
  persist();
}

// ---------- sending ----------
const MAX_MSG = 4096;

/** Splits text into pieces Telegram accepts, preferring line and word boundaries. */
export function chunks(text) {
  const out = [];
  let rest = text;
  while (rest.length > MAX_MSG) {
    let cut = rest.lastIndexOf('\n', MAX_MSG);
    if (cut < MAX_MSG / 2) cut = rest.lastIndexOf(' ', MAX_MSG);
    if (cut < MAX_MSG / 2) cut = MAX_MSG;
    const c = rest.charCodeAt(cut - 1);
    if (c >= 0xd800 && c <= 0xdbff) cut--;   // never cut a surrogate pair in half
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^\s+/, '');
  }
  if (rest) out.push(rest);
  return out;
}

/** Text from stdin (echo Salom | davs -send 4), so that & | < > % need no quoting in cmd. */
function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    let t;
    const finish = () => { clearTimeout(t); process.stdin.pause(); resolve(data.replace(/\s+$/, '')); };
    t = setTimeout(finish, 2500);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => { data += c; clearTimeout(t); t = setTimeout(finish, 2500); });
    process.stdin.on('end', finish);
    process.stdin.on('error', finish);
  });
}

const bodyOr = async (text) => (text || st.repl || process.stdin.isTTY ? text : readStdin());

async function send(text, replyTo) {
  if (needChat() || !text) return;
  const client = await connect();
  const entity = await entityOf();
  if (!st.repl) note(`→ ${st.chat.name}`);   // one-shot calls show who gets the message
  let reply = replyTo;
  for (const part of chunks(text)) {
    await showMsgs([await net(client.sendMessage(entity, { message: part, replyTo: reply }))]);
    reply = undefined;
  }
}

// ---------- download ----------
const BIG_FILE = 300 * 1024 * 1024;
const defaultDir = () => path.join(os.homedir(), 'Downloads', 'terminalgram');

/** "3 5-7 #9 --dir D:\x" -> { nums, dir } */
function parseDownloadArgs(arg) {
  let dir = '';
  const yes = /(?:^|\s)(?:--yes|-y)(?=\s|$)/i.test(arg);
  arg = arg.replace(/(?:^|\s)(?:--yes|-y)(?=\s|$)/gi, ' ');
  const rest = arg.replace(/(?:^|\s)(?:--dir|-o)\s+(?:"([^"]+)"|(\S+))/i, (_, a, b) => { dir = a || b; return ' '; });
  const nums = [];
  for (const t of rest.split(/[\s,]+/).filter(Boolean)) {
    const m = t.match(/^#?(\d+)(?:-#?(\d+))?$/);
    if (!m) return { error: `tushunarsiz: ${t}` };
    const a = parseInt(m[1], 10);
    const b = m[2] ? parseInt(m[2], 10) : a;
    if (b < a || b - a > 99) return { error: `noto'g'ri oraliq: ${t}` };
    for (let n = a; n <= b; n++) nums.push(n);
  }
  return { nums: [...new Set(nums)], dir, yes };
}

function uniquePath(dir, name) {
  const ext = path.extname(name);
  const stem = name.slice(0, name.length - ext.length);
  let p = path.join(dir, name);
  for (let i = 1; fs.existsSync(p) || fs.existsSync(p + '.part'); i++) p = path.join(dir, `${stem} (${i})${ext}`);
  return p;
}

async function downloadOne(client, m, no, dir) {
  const info = mediaInfo(m);
  const mime = (() => { try { return m.file && m.file.mimeType; } catch { return ''; } })();
  let orig = '';
  try { orig = (m.file && m.file.name) || ''; } catch { /* no name */ }
  const ext = extForMime(mime) || (m.photo ? '.jpg' : '');
  const name = orig
    ? safeFileName(`${no}_${orig}`)
    : safeFileName(`${st.chat.name}_${no}_${m.id}${ext}`, `${info.kind}_${m.id}`);
  const dest = uniquePath(dir, name);
  const part = dest + '.part';
  let last = 0;
  const label = `#${no} ${info.kind}`;
  try {
    await client.downloadMedia(m, {
      outputFile: part,
      progressCallback: (got, total) => {
        const now = Date.now();
        if (now - last < 150) return;
        last = now;
        const g = Number(got); const t = Number(total) || info.size;
        progress(`  ${label}: ${t ? Math.floor((g / t) * 100) + '%' : ''} ${formatSize(g)}${t ? ' / ' + formatSize(t) : ''}`);
      },
    });
    fs.renameSync(part, dest);
  } catch (e) {
    try { fs.rmSync(part, { force: true }); } catch { /* ignore */ }
    throw e;
  } finally { endProgress(); }
  ok(`  ${label} -> ${dest}`);
}

async function download(arg) {
  if (needChat()) return;
  const { nums, dir, yes, error } = parseDownloadArgs(arg);
  if (error || !nums.length) { note(error || 'davs -download N [N...] [--dir papka] [-y]   (masalan: -download 3  yoki  -download 3-5)'); return; }
  const missing = nums.filter((n) => !idOf(n));
  if (missing.length) { note(`bunday raqamli xabar yo'q: ${missing.map((n) => '#' + n).join(' ')}`); return; }
  const target = dir ? path.resolve(dir) : path.join(defaultDir(), safeFileName(st.chat.name, 'chat'));
  fs.mkdirSync(target, { recursive: true });
  const client = await connect();
  const got = await net(client.getMessages(await entityOf(), { ids: nums.map(idOf) }));
  let done = 0;
  for (let i = 0; i < nums.length; i++) {
    const m = got[i];
    if (!m) { note(`#${nums[i]}: xabar topilmadi (o'chirilgan bo'lishi mumkin)`); continue; }
    const info = mediaInfo(m);
    if (!info || !info.canDownload) { note(`#${nums[i]}: yuklab olinadigan rasm/video/fayl yo'q`); continue; }
    if (info.size > BIG_FILE && !yes) {
      const sure = process.stdin.isTTY && (await ask(`#${nums[i]} ${info.kind} ${formatSize(info.size)}. Yuklansinmi? "ha" deb yozing (yoki -y)`)).toLowerCase() === 'ha';
      if (!sure) { note(`#${nums[i]}: katta fayl o'tkazib yuborildi. Yuklash uchun: davs -download ${nums[i]} -y`); continue; }
    }
    try { await downloadOne(client, m, nums[i], target); done++; } catch (e) { err(`  #${nums[i]}: ${errText(e)}`); }
  }
  note(`${done}/${nums.length} ta yuklandi: ${target}`);
}

// ---------- commands (name without prefix: -open / /open both work) ----------
export const COMMANDS = {
  help: { help: 'yordam', local: true, run() { printHelp(); } },
  chats: { help: "chatlar ro'yxati", async run() { await loadDialogs(); printDialogs(st.dialogs); } },
  unread: { help: "o'qilmaganlar", async run() { await loadDialogs(); printDialogs(st.dialogs.filter((d) => d.unread)); } },
  open: {
    args: 'N | ism', help: 'N-chatni (yoki ismi bo\'yicha) ochish; argumentsiz: ochiq chatni yangilash',
    async run(arg) {
      const i = await resolveChat(arg);
      if (!i) return;
      const d = await selectChat(i);
      if (!d) return;
      sep(st.chat.name);
      const msgs = await net((await connect()).getMessages(st.entity, { limit: PAGE }));
      if (!msgs.length) note("  (xabar yo'q)");
      await showMsgs([...msgs].reverse());
      persist();
      st.client.markAsRead(st.entity).catch(() => {});
    },
  },
  send: {
    args: '[N] matn', help: 'yuborish: N bilan N-chatga, N siz ochiq chatga',
    async run(arg) {
      const lit = arg.match(/^--\s+([\s\S]*)$/);          // "-send -- 2 dona": literal text to the open chat
      if (lit) { await send(await bodyOr(lit[1])); return; }
      const m = arg.match(/^(\d+)(?:\s+([\s\S]*))?$/);
      if (m) {
        const body = await bodyOr(m[2] || '');
        if (!body) { note('davs -send N matn'); return; }
        // Chat N: load its recent messages silently so #N numbers match what the user can see.
        if (!(await selectChat(parseInt(m[1], 10)))) return;
        const msgs = await net((await connect()).getMessages(st.entity, { limit: PAGE }));
        const quiet = [...msgs].reverse();
        track(quiet); quiet.forEach(remember); quiet.forEach((x) => st.shown.add(x.id));
        st.chat.oldest = quiet.length ? quiet[0].id : 0;
        quiet.forEach((x) => { if (x.out) st.chat.lastOwn = Math.max(st.chat.lastOwn, x.id); else st.chat.lastIn = Math.max(st.chat.lastIn, x.id); });
        await send(body);
      } else await send(await bodyOr(arg));
    },
  },
  reply: {
    args: '[N] matn', help: '#N xabarga javob (N siz: oxirgi kelgan xabarga)',
    async run(arg) {
      if (needChat()) return;
      const m = arg.match(/^#?(\d+)\s+([\s\S]+)/);
      let id; let text;
      if (m) {
        id = idOf(parseInt(m[1], 10));
        if (!id) { note(`#${m[1]} raqamli xabar yo'q`); return; }
        text = m[2];
      } else { id = st.chat.lastIn; text = arg; }
      if (!id) { note("javob beriladigan xabar yo'q. davs -reply N matn"); return; }
      if (!text) { note('davs -reply N matn'); return; }
      await send(text, id);
    },
  },
  delete: {
    args: '[N...]', help: "#N xabarni o'chirish (N siz: oxirgi xabaringiz)",
    async run(arg) {
      if (needChat()) return;
      const nums = (arg.match(/\d+/g) || []).map(Number);
      let ids = nums.map(idOf);
      const bad = nums.filter((n, i) => !ids[i]);
      if (bad.length) { note(`bunday raqamli xabar yo'q: ${bad.map((n) => '#' + n).join(' ')}`); return; }
      if (!ids.length) {
        if (!st.chat.lastOwn) { note("o'chirish uchun xabaringiz yo'q. davs -delete N"); return; }
        ids = [st.chat.lastOwn];
      }
      ids = [...new Set(ids)].slice(0, 100);
      const label = ids.map((id) => '#' + numOf(id)).join(' ');
      const a = (await ask(`${label} o'chirilsinmi? ha = hamma uchun, men = faqat menda`)).toLowerCase();
      if (a !== 'ha' && a !== 'men') { note('bekor qilindi'); return; }
      await net((await connect()).deleteMessages(await entityOf(), ids, { revoke: a === 'ha' }));
      ids.forEach((id) => { if (st.chat.info[id]) st.chat.info[id].text = "[o'chirildi]"; });
      if (ids.includes(st.chat.lastOwn)) st.chat.lastOwn = 0;
      persist();
      ok(`${label} o'chirildi` + (a === 'ha' ? '' : ' (faqat sizda)'));
    },
  },
  download: {
    args: 'N... [--dir papka] [-y]', help: 'rasm/video/faylni #N bo\'yicha yuklab olish (N-M oraliq ham bo\'ladi)',
    run: (arg) => download(arg),
  },
  search: {
    args: "so'z", help: 'chatda qidirish',
    async run(arg) {
      if (needChat()) return;
      if (!arg) { note("davs -search so'z"); return; }
      const r = await net((await connect()).getMessages(await entityOf(), { search: arg, limit: PAGE }));
      sep(`qidiruv: ${arg}`); st.day = '';
      const found = [...r].reverse();
      track(found); found.forEach(remember);
      for (const m of found) render(m);
      persist();
      note(`${r.length} ta topildi`);
    },
  },
  more: {
    help: 'eskiroq xabarlar',
    async run() {
      if (needChat()) return;
      const r = await net((await connect()).getMessages(await entityOf(), { limit: PAGE, offsetId: st.chat.oldest || 0 }));
      if (!r.length) { note("boshqa xabar yo'q"); return; }
      sep('eskiroq'); st.day = '';
      await showMsgs([...r].reverse());
      note("raqamlar o'zgargan bo'lishi mumkin: #1 eng eski xabar");
    },
  },
  back: { help: 'chatdan chiqish', local: true, run() { st.chat = null; st.entity = null; persist(); note('chat yopildi'); } },
  clear: { help: 'ekranni tozalash', local: true, run() { process.stdout.write('\x1b[2J\x1b[3J\x1b[H'); } },
  version: { help: 'versiya', local: true, run() { say(`davs ${VERSION}`); } },
  logout: {
    help: 'akkauntdan chiqish',
    async run() {
      const { Api } = await gram();
      try { await net((await connect()).invoke(new Api.auth.LogOut())); } catch { /* session may be dead */ }
      await shutdown(); store.clearSession(); clearState();
      st.chat = null; st.dialogs = [];
      ok('chiqildi.');
    },
  },
  reset: {
    help: "api_id, api_hash va sessiyani o'chirish", offline: true,
    async run() {
      const a = (await ask('api_id, api_hash va sessiya o\'chadi. "ha" deb yozing')).toLowerCase();
      if (a !== 'ha') { note('bekor qilindi'); return; }
      if (st.client) { const { Api } = await gram(); try { await net(st.client.invoke(new Api.auth.LogOut())); } catch { /* ignore */ } }
      await shutdown(); store.clearAll(); clearState();
      st.chat = null; st.dialogs = [];
      ok("o'chirildi.");
    },
  },
  exit: { help: 'chiqish', local: true, run() { /* handled by the REPL */ } },
};

function printHelp() {
  sep('buyruqlar');
  for (const [n, c] of Object.entries(COMMANDS)) {
    if (n === 'exit') continue;
    print(`  ${yellow(('-' + n + (c.args ? ' ' + c.args : '')).padEnd(24))} ${c.help}`);
  }
  note('"/" ham ishlaydi (-open = /open). Oddiy matn (REPL ichida) ochiq chatga yuboriladi.');
  note('davs yolg\'iz yozilsa, interaktiv rejim ochiladi. Misol: davs -open 1 | davs -send 4 Salom | davs -download 3');
  sep();
}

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

export async function runText(text) {
  if (!st.chat) { note('avval davs -open N'); return; }
  await send(text);
}

// ---------- interactive mode ----------
export function enableRepl() { st.repl = true; }

export async function attachLiveMessages(redrawPrompt) {
  const { NewMessage } = await gram();
  const client = await connect();
  client.addEventHandler(async (ev) => {
    const m = ev.message;
    if (!st.chat || !m || m.chatId == null || !sameId(m.chatId, st.chat.id)) return;
    try {
      await showMsgs([m]);
      client.markAsRead(st.entity || m.chatId).catch(() => {});
      redrawPrompt();
    } catch { /* a failed render must not crash the session */ }
  }, new NewMessage({}));
}

export const promptText = () => (st.chat ? clean(st.chat.name).slice(0, 12).toLowerCase() + '>' : '>');
export const hasChat = () => !!st.chat;
export { errText, store, clearState, VERSION };
export const keyBroken = (e) => /API_ID_INVALID|API_ID_PUBLISHED_FLOOD/.test(errText(e));
export const sessionDead = (e) => /AUTH_KEY_UNREGISTERED|SESSION_REVOKED/.test(errText(e));
