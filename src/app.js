import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { NewMessage } from 'telegram/events';
import { Logger } from 'telegram/extensions';
import { LogLevel } from 'telegram/extensions/Logger';
import { term } from './term.js';
import { store, isValidApiId, isValidApiHash } from './storage.js';
import { dialogName, shortTime, errText, clean, msgText, senderName, mediaInfo, formatSize, extForMime, safeFileName } from './format.js';
import { saveFile, native } from './download.js';
import * as updater from './update.js';
import { pickFile, MAX_UPLOAD } from './upload.js';
import { CustomFile } from 'telegram/client/uploads';
import { Buffer } from 'buffer';

const VERSION = __APP_VERSION__;
// Build-time key (see build.mjs). When present, users log in with phone + code only.
const BUILT_IN = __TG_API_ID__ ? { apiId: __TG_API_ID__, apiHash: __TG_API_HASH__ } : null;
const PAGE = 20;

// A request that gets no answer in this time is given up, so one lost
// request can never lock the whole app (busy) while the network is down.
const NET_TIMEOUT = 20000;

const state = {
  client: null,
  ready: false,   // logged in
  online: false,  // logged in and the connection is up right now
  dialogs: [],
  cur: null,      // open dialog
  oldestId: 0,    // smallest message id printed for the open chat (/more)
  newestId: 0,    // largest message id printed for the open chat (catch-up after reconnect)
  shown: new Set(), // message ids already printed for the open chat
  lastOwnId: 0,   // newest own message id in the open chat (/delete without ID)
  lastInId: 0,    // newest incoming message id in the open chat (/reply without N)
  // Short numbers: ids[n - 1] is the real id of message #n. Sorted by id, which in
  // Telegram means by time, so #1 is the oldest message loaded in the open chat.
  ids: [],
  info: new Map(),       // real id -> { who, text } for "↳" quote lines
  replyWait: new Set(),  // quoted ids whose text is not loaded yet
  busy: false,
};

// Errors after which retrying the same login step is pointless.
const FATAL_LOGIN = /API_ID_INVALID|API_ID_PUBLISHED_FLOOD|AUTH_RESTART|PHONE_NUMBER_BANNED|FLOOD_WAIT/;

class NetTimeout extends Error {}

function net(p) {
  let t;
  const timer = new Promise((_, reject) => {
    t = setTimeout(() => reject(new NetTimeout("tarmoq javob bermadi. Aloqani tekshirib, qayta urinib ko'ring")), NET_TIMEOUT);
  });
  return Promise.race([p, timer]).finally(() => clearTimeout(t));
}

// ---------- status ----------
function unreadTotal() { return state.dialogs.reduce((a, d) => a + (d.unreadCount || 0), 0); }
function refreshStatus() {
  term.setStatus({
    online: state.online,
    net: state.ready && !state.online ? 'ulanmoqda…' : '',
    unread: unreadTotal(),
    chat: state.cur ? dialogName(state.cur, 16) : '',
    busy: state.busy,
  });
}
function promptFor(d) { return d ? dialogName(d, 12).toLowerCase() + '>' : '>'; }

// ---------- dialogs ----------
async function loadDialogs() {
  state.dialogs = await net(state.client.getDialogs({ limit: 30 }));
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

// ---------- short message numbers ----------
const numOf = (id) => state.ids.indexOf(Number(id)) + 1; // 0 = not numbered
const idOf = (n) => state.ids[n - 1] || 0;

/** Gives message ids short numbers. Returns true if older ids moved existing numbers up. */
function track(msgs) {
  let shifted = false;
  for (const { id } of msgs) {
    const ids = state.ids;
    if (ids.includes(id)) continue;
    if (!ids.length || id > ids[ids.length - 1]) { ids.push(id); continue; }
    ids.splice(ids.findIndex((x) => x > id), 0, id);
    shifted = true;
  }
  return shifted;
}

function snippet(m) {
  const t = clean(msgText(m)).replace(/\s+/g, ' ').trim();
  return t.length > 40 ? t.slice(0, 40) + '…' : t;
}

function remember(m) {
  state.info.set(m.id, { who: senderName(m, state.cur ? dialogName(state.cur) : '?'), text: snippet(m) });
}

function render(m) {
  remember(m);
  const ref = m.replyTo && m.replyTo.replyToMsgId;
  let reply = null;
  if (ref) {
    reply = { ref, no: numOf(ref), ...(state.info.get(ref) || {}) };
    if (!state.info.has(ref)) state.replyWait.add(ref);
  }
  term.msg(m, state.cur ? dialogName(state.cur) : '?', { no: numOf(m.id), reply });
}

/** Loads the text of quoted messages that are not on screen, in one request. */
async function loadQuotes() {
  const d = state.cur;
  const ids = [...state.replyWait];
  state.replyWait.clear();
  if (!d || !ids.length) return;
  try {
    const r = await net(state.client.getMessages(d.entity, { ids }));
    if (state.cur !== d) return;
    const got = new Map([...r].filter(Boolean).map((m) => [m.id, m]));
    ids.forEach((id) => {
      if (got.has(id)) remember(got.get(id));
      term.setReply(id, state.info.get(id) || { who: '', text: "[o'chirilgan xabar]" });
    });
  } catch { /* the quote stays "…" */ }
}

/** Prints messages (oldest first), keeping numbers in time order. */
function showMsgs(msgs) {
  const fresh = msgs.filter((m) => !state.shown.has(m.id)); // e.g. catch-up and an update together
  if (!fresh.length) return;
  const shifted = track(fresh);
  fresh.forEach((m) => {
    state.shown.add(m.id);
    render(m);
    if (m.id > state.newestId) state.newestId = m.id;
    if (m.out && m.id > state.lastOwnId) state.lastOwnId = m.id;
    if (!m.out && m.id > state.lastInId) state.lastInId = m.id;
  });
  if (shifted) {
    term.renumber(numOf);
    term.dim("raqamlar vaqt bo'yicha yangilandi: #1 eng eski xabar");
  }
  loadQuotes();
}

function showMsg(m) { showMsgs([m]); }

function printMessages(msgs) {
  showMsgs(msgs);
  msgs.forEach((m) => { if (!state.oldestId || m.id < state.oldestId) state.oldestId = m.id; });
}

function msgLabel(id) {
  const i = state.info.get(id);
  return `#${numOf(id)}` + (i ? ` (${i.text})` : '');
}

async function deleteMessages(ids) {
  const label = ids.length === 1 ? msgLabel(ids[0]) : ids.map((id) => '#' + numOf(id)).join(' ');
  const a = (await term.ask(`${label} o'chirilsinmi? ha = hamma uchun, men = faqat menda`)).toLowerCase();
  term.setPrompt(promptFor(state.cur));
  if (a !== 'ha' && a !== 'men') { term.dim('bekor qilindi'); return; }
  if (!state.online) { term.dim("aloqa yo'q. Ulangach qayta urinib ko'ring"); return; }
  await net(state.client.deleteMessages(state.cur.entity, ids, { revoke: a === 'ha' }));
  term.markDeleted(ids);
  ids.forEach((id) => {
    const i = state.info.get(id);
    if (i) { i.text = "[o'chirildi]"; term.setReply(id, i); }
  });
  if (ids.includes(state.lastOwnId)) state.lastOwnId = 0;
  term.ok(`${label} o'chirildi` + (a === 'ha' ? '' : ' (faqat sizda)'));
}

async function openChat(i) {
  const d = state.dialogs[i - 1];
  if (!Number.isInteger(i) || !d) { term.dim("bunday chat yo'q. /chats"); return; }
  state.cur = d;
  state.oldestId = 0;
  state.newestId = 0;
  state.shown = new Set();
  state.lastOwnId = 0;
  state.lastInId = 0;
  state.ids = [];
  state.info = new Map();
  state.replyWait = new Set();
  term.resetDay();
  term.setPrompt(promptFor(d));
  term.acc(dialogName(d, 40));
  const msgs = await net(state.client.getMessages(d.entity, { limit: PAGE }));
  if (state.cur !== d) return; // user left the chat (/back) while it was loading
  printMessages([...msgs].reverse());
  if (!msgs.length) term.dim('  (xabar yo\'q)');
  state.client.markAsRead(d.entity).catch(() => { /* not critical */ });
  d.unreadCount = 0;
  refreshStatus();
}

const MAX_MSG = 4096;

/** Splits text into pieces Telegram accepts, preferring line and word boundaries. */
function chunks(text) {
  const out = [];
  let rest = text;
  while (rest.length > MAX_MSG) {
    let cut = rest.lastIndexOf('\n', MAX_MSG);
    if (cut < MAX_MSG / 2) cut = rest.lastIndexOf(' ', MAX_MSG);
    if (cut < MAX_MSG / 2) cut = MAX_MSG;
    const c = rest.charCodeAt(cut - 1);
    if (c >= 0xd800 && c <= 0xdbff) cut--; // never cut an emoji (surrogate pair) in half
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^\s+/, '');
  }
  if (rest) out.push(rest);
  return out;
}

async function send(text, replyTo) {
  if (!state.cur) { term.dim('avval /open N'); return; }
  if (!text) return;
  let reply = replyTo;
  for (const part of chunks(text)) {
    await sendOne(part, reply);
    reply = undefined; // only the first piece answers the quoted message
  }
}

async function sendOne(text, replyTo) {
  const chat = state.cur;
  const p = state.client.sendMessage(chat.entity, { message: text, replyTo });
  try {
    showMsg(await net(p));
  } catch (e) {
    if (!(e instanceof NetTimeout)) throw e;
    // The request may still go out once the connection is back: show it then.
    p.then((m) => { if (state.cur === chat) showMsg(m); term.dim('kechikkan xabar yuborildi'); }).catch(() => {});
    throw new Error("xabar hali yuborilmadi (tarmoq javob bermadi). Aloqa tiklansa o'zi yuboriladi, takrorlashdan oldin chatni tekshiring");
  }
}

// ---------- upload ----------
/** /upload [-g] [izoh]: pick a file (or, with -g, a photo/video from the gallery) and send it to the open chat. */
async function upload(arg, replyTo) {
  if (needChat()) return;
  const gallery = /^-g(\s|$)/i.test(arg);
  const caption = (gallery ? arg.slice(2) : arg).trim();
  const chat = state.cur;
  term.dim(gallery ? 'galereya ochilmoqda…' : 'fayl tanlang…');
  const file = await pickFile({ mediaOnly: gallery });
  if (!file) { term.dim('bekor qilindi'); return; }
  if (state.cur !== chat) { term.dim('chat almashdi, yuborilmadi'); return; }
  if (!file.size) { term.dim("bo'sh fayl yuborilmaydi"); return; }
  if (file.size > MAX_UPLOAD) { term.err(`fayl katta: ${formatSize(file.size)} (eng ko'pi ${formatSize(MAX_UPLOAD)})`); return; }
  const name = safeFileName(file.name || 'fayl', 'fayl');
  const label = `${name} (${formatSize(file.size)})`;
  const line = term.dim(`${label}: tayyorlanmoqda…`);
  try {
    const buf = Buffer.from(await file.arrayBuffer());
    let shown = 0;
    const m = await state.client.sendFile(chat.entity, {
      file: new CustomFile(name, file.size, '', buf),
      caption: caption || undefined,
      replyTo,
      forceDocument: !gallery && !/^(image|video)\//.test(file.type || ''),
      progressCallback: (p) => {
        const now = Date.now();
        if (now - shown < 250) return;
        shown = now;
        line.textContent = `${label}: ${Math.floor(Number(p) * 100)}%`;
      },
    });
    line.textContent = `${label}: yuborildi`;
    if (state.cur === chat) showMsg(m);
  } catch (e) {
    line.textContent = `${label}: yuborilmadi`;
    throw e;
  }
}

// ---------- download ----------
// The whole file is held in memory before it is written, so phones get a limit.
const ASK_SIZE = 100 * 1024 * 1024;
const MAX_SIZE = 500 * 1024 * 1024;
const STALL = 60000; // no new bytes for this long = the download is given up
let dlQueue = Promise.resolve();

/** "3 5-7 #9" -> [3, 5, 6, 7, 9]; { error } for anything else. */
function parseNums(arg) {
  const nums = [];
  for (const t of arg.split(/[\s,]+/).filter(Boolean)) {
    const m = t.match(/^#?(\d+)(?:-#?(\d+))?$/);
    if (!m) return { error: `tushunarsiz: ${t}` };
    const a = parseInt(m[1], 10);
    const b = m[2] ? parseInt(m[2], 10) : a;
    if (b < a || b - a > 99) return { error: `noto'g'ri oraliq: ${t}` };
    for (let n = a; n <= b; n++) nums.push(n);
  }
  return { nums: [...new Set(nums)] };
}

function fileNameFor(m, no, chatName, kind) {
  let orig = '';
  let mime = '';
  try { orig = (m.file && m.file.name) || ''; mime = (m.file && m.file.mimeType) || ''; } catch { /* no file info */ }
  const ext = extForMime(mime) || (m.photo ? '.jpg' : '');
  return orig ? safeFileName(`${no}_${safeFileName(orig)}`) : safeFileName(`${chatName}_${no}_${m.id}${ext}`, `${kind}_${m.id}`);
}

/** Fetches the media with a progress line. GramJS has no timeout of its own here: watch for a stall. */
function fetchMedia(m, line, label, size) {
  let last = Date.now();
  let shown = 0;
  let timer;
  const stalled = new Promise((_, reject) => {
    timer = setInterval(() => {
      if (Date.now() - last > STALL) reject(new Error("yuklash to'xtab qoldi (tarmoq). Qayta urinib ko'ring"));
    }, 5000);
  });
  const p = state.client.downloadMedia(m, {
    progressCallback: (got, total) => {
      last = Date.now();
      if (last - shown < 250) return;
      shown = last;
      const g = Number(got);
      const t = Number(total) || size;
      line.textContent = `${label}: ${t ? Math.floor((g / t) * 100) + '% ' : ''}${formatSize(g)}${t ? ' / ' + formatSize(t) : ''}`;
    },
  });
  return Promise.race([p, stalled]).finally(() => clearInterval(timer));
}

async function downloadOne(m, no, chatName) {
  const info = mediaInfo(m);
  const label = `#${no} ${info.kind}`;
  const line = term.dim(`${label}: yuklanmoqda…`);
  try {
    const data = await fetchMedia(m, line, label, info.size);
    if (!data || !data.length) throw new Error("bo'sh fayl keldi");
    const where = await saveFile(safeFileName(chatName, 'chat'), fileNameFor(m, no, chatName, info.kind), data);
    line.textContent = `${label}: tayyor`;
    term.ok(`${label} → ${where}`);
  } catch (e) {
    line.textContent = `${label}: yuklanmadi`;
    term.err(`#${no}: ${errText(e)}`);
  }
}

async function download(arg) {
  if (needChat()) return;
  const { nums, error } = parseNums(arg);
  if (error || !nums.length) { term.dim(error || '/download N [N...]  (masalan: /download 3  yoki  /download 3-5)'); return; }
  const missing = nums.filter((n) => !idOf(n));
  if (missing.length) { term.dim(`bunday raqamli xabar yo'q: ${missing.map((n) => '#' + n).join(' ')}`); return; }
  const d = state.cur;
  const chatName = dialogName(d, 40);
  const got = await net(state.client.getMessages(d.entity, { ids: nums.map(idOf) }));
  const jobs = [];
  for (let i = 0; i < nums.length; i++) {
    const m = got[i];
    const no = nums[i];
    if (!m) { term.dim(`#${no}: xabar topilmadi (o'chirilgan bo'lishi mumkin)`); continue; }
    const info = mediaInfo(m);
    if (!info || !info.canDownload) { term.dim(`#${no}: yuklab olinadigan rasm/video/fayl yo'q`); continue; }
    if (native() && info.size > MAX_SIZE) { term.dim(`#${no}: ${formatSize(info.size)} — telefonda ${formatSize(MAX_SIZE)} gacha yuklanadi`); continue; }
    if (info.size > ASK_SIZE) {
      const a = (await term.ask(`#${no} ${info.kind} ${formatSize(info.size)}. Yuklansinmi? "ha" deb yozing`)).toLowerCase();
      term.setPrompt(promptFor(state.cur));
      if (a !== 'ha') { term.dim(`#${no}: o'tkazib yuborildi`); continue; }
    }
    jobs.push({ m, no });
  }
  if (!jobs.length) return;
  term.dim(native()
    ? `${jobs.length} ta fayl navbatga qo'yildi → Documents/terminalgram/${safeFileName(chatName, 'chat')}. Bu orada boshqa buyruqlar ishlaydi`
    : `${jobs.length} ta fayl navbatga qo'yildi. Bu orada boshqa buyruqlar ishlaydi`);
  // In the background, one file at a time, so commands are not blocked by a big video.
  dlQueue = dlQueue.then(async () => {
    for (const j of jobs) await downloadOne(j.m, j.no, chatName);
  });
}

// ---------- in-app update (Android) ----------
let updating = false;

async function openInstaller() {
  const r = await updater.install();
  if (r && r.needsPermission) term.dim("Sozlamalarda \"Ushbu manbadan ruxsat berish\" ni yoqing, so'ng ilovaga qaytib /update ni qayta yozing");
  else term.dim("o'rnatish oynasi ochildi: \"Yangilash\" ni bosing. Sessiya va sozlamalar saqlanib qoladi");
}

async function runUpdate() {
  if (desk) return runDesktopUpdate();
  if (!updater.supported()) { term.dim(`ilova ichida yangilash faqat Android va desktop ilovada. Yangi versiyalar: ${updater.RELEASES_PAGE}`); return; }
  if (updating) { term.dim('yangilanish allaqachon yuklanmoqda…'); return; }
  const { versionName } = await updater.installed();
  const rel = await updater.latest();
  if (!rel || !updater.newer(rel.version, versionName)) { term.ok(`eng yangi versiya o'rnatilgan (${versionName})`); return; }
  term.acc(`yangi versiya: ${rel.version} (hozir ${versionName}), ${formatSize(rel.size)}`);
  updating = true;
  const line = term.dim('yuklanmoqda…');
  // In the background, so the app stays usable while the APK downloads.
  (async () => {
    try {
      await updater.download(rel, (got, total) => {
        line.textContent = `yuklanmoqda: ${Math.floor((got / total) * 100)}% ${formatSize(got)} / ${formatSize(total)}`;
      });
      line.textContent = `yuklandi va tekshirildi (SHA-256): terminalgram ${rel.version}`;
      await openInstaller();
    } catch (e) {
      line.textContent = 'yangilanish yuklanmadi';
      term.err(errText(e));
    } finally { updating = false; }
  })();
}

/** Once at startup, quietly: a line about a new release, never an install. */
async function announceUpdate() {
  if (desk) return hintDesktopUpdate();
  try {
    const u = await updater.checkQuietly();
    if (u) term.acc(`yangi versiya bor: ${u.next.version} (hozir ${u.current}). O'rnatish: /update`);
  } catch { /* offline or rate-limited: /update will say why */ }
}

// ---------- connection ----------
// GramJS reconnects by itself (connectionRetries: Infinity), but it never tells the
// UI. Watch the sender state and the browser network events instead.
function linkUp() {
  const s = state.client && state.client._sender;
  return !!(s && s.isConnected() && !s.isReconnecting && navigator.onLine !== false);
}

let downSince = 0;
function watchLink() {
  if (!state.ready || !state.client) return;
  const s = state.client._sender;
  const up = linkUp();
  // Safety net: a sender that gave up and is not trying any more.
  if (!up && navigator.onLine !== false && s && !s.isConnected() && !s.isReconnecting && !s.isConnecting) {
    if (!downSince) downSince = Date.now();
    else if (Date.now() - downSince > 10000) { downSince = 0; state.client.connect().catch(() => {}); }
  } else downSince = 0;
  if (up === state.online) return;
  state.online = up;
  refreshStatus();
  if (up) { term.ok('qayta ulandi.'); catchUp(); } else term.err("aloqa uzildi. Qayta ulanmoqda…");
}

function onNetworkBack() {
  // After a network switch the old socket may look open but be dead: start a fresh one.
  const s = state.client && state.client._sender;
  if (state.ready && s && s.isConnected() && !s.isReconnecting) {
    s.reconnect();
    // Count it as a drop even if it is over before the next watchdog tick,
    // so "qayta ulandi" and catchUp() always follow.
    state.online = false;
    refreshStatus();
  }
  watchLink();
}

// Messages that arrived while offline are not pushed again: fetch them.
async function catchUp() {
  try {
    const fresh = await net(state.client.getDialogs({ limit: 30 }));
    for (const d of state.dialogs) {
      const f = fresh.find((x) => x.id != null && d.id != null && x.id.toString() === d.id.toString());
      if (f) d.unreadCount = f.unreadCount;
    }
    const d = state.cur;
    if (d && state.newestId) {
      const r = await net(state.client.getMessages(d.entity, { minId: state.newestId, limit: 50 }));
      if (state.cur !== d) return;
      showMsgs([...r].reverse());
      d.unreadCount = 0;
      if (r.length) state.client.markAsRead(d.entity).catch(() => {});
    }
    refreshStatus();
  } catch { /* the next reconnect tries again */ }
}

// ---------- commands ----------
const needChat = () => { if (state.cur) return false; term.dim('avval /open N'); return true; };

const COMMANDS = {
  '/help': {
    help: 'yordam',
    run() {
      term.sep('buyruqlar');
      Object.entries(COMMANDS).forEach(([name, c]) => term.help(name + (c.args ? ' ' + c.args : ''), c.help));
      term.dim("oddiy matn ochiq chatga yuboriladi. \"/\" o'rniga \"-\" ham ishlaydi: -open 2, -reply 3 xo'p");
      term.sep();
    },
    local: true,
  },
  '/chats': { help: "chatlar ro'yxati", async run() { await loadDialogs(); printDialogs(state.dialogs); } },
  '/unread': { help: "o'qilmaganlar", async run() { await loadDialogs(); printDialogs(state.dialogs.filter((d) => d.unreadCount)); } },
  '/open': {
    args: 'N | ism', help: "N-chatni (yoki ismi bo'yicha) ochish",
    async run(arg) {
      if (!state.dialogs.length) await loadDialogs();
      if (!arg || /^\d+$/.test(arg)) { await openChat(parseInt(arg, 10)); return; }
      const q = arg.toLowerCase();
      const hits = state.dialogs.map((d, k) => ({ d, n: k + 1 })).filter(({ d }) => dialogName(d, 64).toLowerCase().includes(q));
      const exact = hits.filter(({ d }) => dialogName(d, 64).toLowerCase() === q);
      if (hits.length === 1 || exact.length === 1) { await openChat((exact.length === 1 ? exact : hits)[0].n); return; }
      if (!hits.length) { term.dim(`"${clean(arg)}" nomli chat yo'q. /chats`); return; }
      term.dim('bir nechta mos chat, raqamini bosing:');
      hits.forEach(({ d, n }) => term.row([[String(n), 'ix'], [dialogName(d, 64), 'grow']], false, () => exec('/open ' + n)));
    },
  },
  '/back': {
    help: 'chatdan chiqish',
    local: true,
    run() { state.cur = null; term.setPrompt('>'); refreshStatus(); term.dim('chat yopildi'); },
  },
  '/send': { args: 'matn', help: 'xabar yuborish', run: (arg) => send(arg) },
  '/upload': {
    args: '[-g] [izoh]', help: "fayl yuborish: fayllar oynasi ochiladi (-g: galereya)",
    run: (arg) => upload(arg),
  },
  '/reply': {
    args: '[N] matn', help: '#N xabarga javob (N siz: oxirgi kelgan xabarga)',
    async run(arg) {
      if (needChat()) return;
      const m = arg.match(/^#?(\d+)\s+([\s\S]+)/);
      let id;
      let text;
      if (m) {
        id = idOf(parseInt(m[1], 10));
        if (!id) { term.dim(`#${m[1]} raqamli xabar yo'q. Raqam xabar sarlavhasida ko'rinadi`); return; }
        text = m[2];
      } else {
        id = state.lastInId;
        if (!id) { term.dim('javob beriladigan xabar yo\'q. /reply N matn'); return; }
        text = arg;
      }
      if (!text) { term.dim('/reply N matn'); return; }
      await send(text, id);
    },
  },
  '/delete': {
    args: '[N...]', help: "#N xabarni o'chirish (N siz: oxirgi xabaringiz)",
    async run(arg) {
      if (needChat()) return;
      const nums = (arg.match(/\d+/g) || []).map(Number);
      let ids = nums.map(idOf);
      const bad = nums.filter((n, i) => !ids[i]);
      if (bad.length) { term.dim(`bunday raqamli xabar yo'q: ${bad.map((n) => '#' + n).join(' ')}`); return; }
      if (!ids.length) {
        if (!state.lastOwnId) { term.dim("o'chirish uchun xabaringiz yo'q. /delete N yoki xabarni bosing"); return; }
        ids = [state.lastOwnId];
      }
      await deleteMessages([...new Set(ids)].slice(0, 100));
    },
  },
  '/download': {
    args: 'N...', help: "#N rasm/video/faylni yuklab olish (3 5-7 ham bo'ladi)",
    run: (arg) => download(arg),
  },
  '/search': {
    args: "so'z", help: 'chatda qidirish',
    async run(arg) {
      if (needChat()) return;
      if (!arg) { term.dim("/search so'z"); return; }
      const d = state.cur;
      const r = await net(state.client.getMessages(d.entity, { search: arg, limit: PAGE }));
      if (state.cur !== d) return;
      term.sep(`qidiruv: ${arg}`); term.resetDay();
      const found = [...r].reverse();
      // Found messages get numbers too, so they can be answered or deleted.
      const shifted = track(found);
      found.forEach(render);
      if (shifted) term.renumber(numOf);
      loadQuotes();
      term.dim(`${r.length} ta topildi`);
    },
  },
  '/more': {
    help: 'eskiroq xabarlar',
    async run() {
      if (needChat()) return;
      const d = state.cur;
      const r = await net(state.client.getMessages(d.entity, { limit: PAGE, offsetId: state.oldestId || 0 }));
      if (state.cur !== d) return;
      if (!r.length) { term.dim('boshqa xabar yo\'q'); return; }
      term.sep('eskiroq'); term.resetDay();
      printMessages([...r].reverse());
    },
  },
  '/clear': { help: 'ekranni tozalash', run() { term.clear(); }, local: true },
  '/version': { help: 'versiya', local: true, async run() { let v = VERSION; try { if (updater.supported()) v = (await updater.installed()).versionName; } catch { /* web build version */ } term.dim(`terminalgram ${v}`); } },
  '/update': {
    help: 'yangi versiyani yuklab, o\'rnatish',
    offline: true, // needs GitHub, not Telegram
    run: () => runUpdate(),
  },
  '/logout': {
    help: 'akkauntdan chiqish',
    async run() {
      try { await net(state.client.invoke(new Api.auth.LogOut())); } catch { /* session may be dead already */ }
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
      if (state.client && state.online) { try { await net(state.client.invoke(new Api.auth.LogOut())); } catch { /* ignore */ } }
      await shutdown();
      store.clearAll();
      term.ok("o'chirildi.");
      setTimeout(() => location.reload(), 800);
    },
  },
};

// ---------- /update on desktop ----------
// The Electron bridge checks GitHub Releases and installs the new version in place.
// runUpdate()/announceUpdate() above send the desktop app here; Android uses update.js.
const desk = window.terminalgramDesktop && window.terminalgramDesktop.update;
let progressLine = null;

async function runDesktopUpdate() {
  term.dim('yangilanish tekshirilmoqda…');
  const r = await desk.check();
  if (r.mode === 'dev') { term.dim(`ishlab chiqish rejimi (${r.current}): yangilanish faqat o'rnatilgan ilovada ishlaydi`); return; }
  if (r.error) { term.err(`yangilanishni tekshirib bo'lmadi: ${r.error}`); return; }
  if (!r.available) { term.ok(`eng so'nggi versiya o'rnatilgan (${r.current})`); return; }
  term.acc(`yangi versiya: ${r.latest} (hozirgi: ${r.current})`);
  if (r.mode !== 'auto') {
    const a = await term.ask("bu nusxa (portable) o'zini yangilay olmaydi. Releases sahifasi brauzerda ochilsinmi? \"ha\" deb yozing");
    term.setPrompt(promptFor(state.cur));
    if (a.toLowerCase() === 'ha') await desk.openReleases();
    return;
  }
  const a = await term.ask('yuklab olib o\'rnatilsinmi? Ilova qayta ishga tushadi, sessiya saqlanadi. "ha" deb yozing');
  term.setPrompt(promptFor(state.cur));
  if (a.toLowerCase() !== 'ha') { term.dim('bekor qilindi'); return; }
  progressLine = term.dim('yuklanmoqda… 0%');
  const d = await desk.download();
  if (d.error) { term.err(`yuklab bo'lmadi: ${d.error}`); return; }
  progressLine.textContent = 'yuklanmoqda… 100%';
  term.ok("yuklab olindi. Ilova yopilib, yangi versiya o'rnatiladi va o'zi qayta ochiladi…");
  await new Promise((res) => setTimeout(res, 1200));
  await desk.install();
}

/** Login prompt that also takes /update, so an old version that can't log in can still update. */
async function askLogin(label, opts) {
  for (;;) {
    const v = await term.ask(label, opts);
    if (v.toLowerCase() !== '/update' || !(desk || updater.supported())) return v;
    try { await runUpdate(); } catch (e) { term.err(errText(e)); }
  }
}

// Quiet check at start: only says something when there is a new version.
async function hintDesktopUpdate() {
  try {
    const r = await desk.check();
    if (r.available) term.acc(`yangi versiya bor: ${r.latest} (hozirgi: ${r.current}). O'rnatish: /update`);
  } catch { /* no hint */ }
}

if (desk) {
  desk.onProgress((p) => { if (progressLine) progressLine.textContent = `yuklanmoqda… ${p}%`; });
}

async function exec(input) {
  const typed = input;
  // "-open 2" = "/open 2": "/" is hard to reach on phone keyboards. Only known command
  // names count, so ordinary text like "-5 daraja" is still sent as a message.
  const dash = input.match(/^--?([a-zA-Z]+)(?=\s|$)/);
  if (dash && COMMANDS['/' + dash[1].toLowerCase()]) input = '/' + input.slice(dash[0].length - dash[1].length);
  const name = input.split(/\s+/)[0];
  const isCmd = input.startsWith('/');
  const cmd = isCmd ? COMMANDS[name.toLowerCase()] : null;
  // Local commands (/back, /clear, /help) never wait for the network.
  if (state.busy && !(cmd && cmd.local)) { term.dim('oldingi buyruq bajarilmoqda, kuting… (/back, /clear ishlaydi)'); return; }
  term.line(`${term.prompt()} ${typed}`, 'd echo');
  if (isCmd && !cmd) { term.dim("noma'lum buyruq. /help"); return; }
  if (cmd && cmd.local) { cmd.run(input.slice(name.length).trim()); return; }
  if (!cmd || !cmd.offline) {
    if (!state.ready) { term.dim('ulanmagan. /reset yoki ilovani qayta oching'); return; }
    if (!state.online) { term.dim("aloqa yo'q, qayta ulanmoqda… Ulangach qayta urinib ko'ring"); return; }
  }
  state.busy = true; refreshStatus();
  try {
    if (isCmd) await cmd.run(input.slice(name.length).trim());
    else await send(input);
  } catch (e) {
    term.err(errText(e));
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
    apiId = parseInt(await askLogin('api_id', { mode: 'numeric' }), 10);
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
  state.online = false;
  if (state.client) { try { await net(state.client.destroy()); } catch { /* ignore */ } }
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
    const n = numOf(id);
    if (!n) return;
    if (action === 'reply') term.setInput(`/reply ${n} `);
    if (action === 'delete') exec(`/delete ${n}`);
    if (action === 'download') exec(`/download ${n}`);
  });
  refreshStatus();
  term.acc(`terminalgram ${VERSION}`);
  term.dim('Telegram terminal klient. /help');
  setTimeout(announceUpdate, 3000);
  if (!store.encrypted()) term.err("tizimda kalitlar ombori (keyring) yo'q: sessiya saqlanmaydi, har safar qaytadan kirasiz");

  const creds = BUILT_IN || store.getCreds() || await askCreds();
  if (!store.getSession()) term.dim('Kirish: telefon raqamingiz va Telegram yuborgan kod.');

  const logger = new Logger(LogLevel.ERROR);
  state.client = new TelegramClient(new StringSession(store.getSession()), creds.apiId, creds.apiHash, {
    connectionRetries: Infinity, // keep reconnecting until the network is back
    useWSS: true,
    deviceModel: 'terminalgram',
    systemVersion: (window.terminalgramDesktop && window.terminalgramDesktop.system)
      || (navigator.userAgent.match(/Android [\d.]+/) || ['web'])[0],
    appVersion: VERSION,
    baseLogger: logger,
  });

  term.dim('ulanmoqda…');
  let fatal = null;
  await state.client.start({
    phoneNumber: () => askLogin('telefon (+998...)', { mode: 'tel' }),
    phoneCode: () => askLogin('Telegram kodi', { mode: 'numeric' }),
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
  state.ready = true;
  state.online = linkUp();
  refreshStatus();
  term.setPrompt('>');
  state.client.addEventHandler(onNewMessage, new NewMessage({}));
  setInterval(watchLink, 2000);
  window.addEventListener('offline', watchLink);
  window.addEventListener('online', onNetworkBack);
  // Desktop only: the socket dies while the laptop sleeps. Android has no such bridge.
  if (window.terminalgramDesktop && typeof window.terminalgramDesktop.onResume === 'function') {
    window.terminalgramDesktop.onResume(onNetworkBack);
  }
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
  state.online = false;
  refreshStatus();
});
