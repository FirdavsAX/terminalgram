// Replaces the "telegram" packages with an in-memory fake, so davs can be tested without an account.
const fs = require('fs');
const NOW = Math.floor(Date.now() / 1000);
const mk = (id, text, o = {}) => ({ id, message: text, date: NOW - (100 - id) * 60, out: false, sender: { firstName: 'Ali' }, chatId: 'c1', ...o });
const msgs = [
  mk(101, "salom"),
  mk(102, 'rasm \u001b[31mqizil', { media: {}, photo: {}, file: { size: 245000, mimeType: 'image/jpeg' } }),
  mk(103, '', { media: {}, video: {}, document: {}, file: { size: 12400000, mimeType: 'video/mp4', name: '..\\..\\evil:video.mp4' } }),
  mk(104, 'javob', { out: true, replyTo: { replyToMsgId: 101 } }),
];
// DAVS_MOCK=bulk: one chat with 45 unread incoming messages (ids 201-245; 200 is the last read one).
const BULK = process.env.DAVS_MOCK === 'bulk';
const bulk = Array.from({ length: 45 }, (_, i) => mk(201 + i, 'bulk ' + (201 + i), { chatId: 'c3' }));
const sent = [];
const logRead = (o) => {
  if (!process.env.DAVS_HOME) return;
  fs.mkdirSync(process.env.DAVS_HOME, { recursive: true });
  fs.appendFileSync(require('path').join(process.env.DAVS_HOME, 'read.log'), JSON.stringify(o) + '\n');
};
class Client {
  constructor() { this.session = { save: () => 'SESSION' }; }
  async start() {}
  async destroy() {}
  async getDialogs() {
    // With DAVS_MOCK_STATEFUL the read position follows markAsRead calls (read.log) like a real server.
    const marked = () => {
      if (!process.env.DAVS_MOCK_STATEFUL) return 0;
      try { return Math.max(...fs.readFileSync(require('path').join(process.env.DAVS_HOME, 'read.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l).maxId)); } catch { return 0; }
    };
    const dlg = (id, title, list, e, base, date) => {
      const readMax = Math.max(base, marked());
      return { id, title, unreadCount: list.filter((m) => !m.out && m.id > readMax).length, date, entity: { e }, dialog: { readInboxMaxId: readMax } };
    };
    if (BULK) return [dlg('c3', 'Bulk', bulk, 3, 200, NOW)];
    return [
      dlg('c1', 'Ali', msgs, 1, 101, NOW),
      { id: 'c2', title: 'Dilnoza', unreadCount: 0, date: NOW - 999, entity: { e: 2 }, dialog: { readInboxMaxId: 0 } },
    ];
  }
  async getMessages(_e, o) {
    if (o.ids) return o.ids.map((id) => msgs.find((m) => m.id === id));
    // Like Telegram: newest first, unless reverse; minId / offsetId bound the range, limit cuts the rest.
    let list = [...(_e && _e.e === 3 ? bulk : msgs)];
    if (o.minId) list = list.filter((m) => m.id > o.minId);
    if (o.offsetId) list = list.filter((m) => m.id < o.offsetId);
    if (!o.reverse) list.reverse();
    return o.limit ? list.slice(0, o.limit) : list;
  }
  async sendMessage(_e, o) { const m = mk(105 + sent.length, o.message, { out: true, replyTo: o.replyTo ? { replyToMsgId: o.replyTo } : undefined }); sent.push(m); return m; }
  async sendFile(_e, o) {
    o.progressCallback(0.5);
    if (process.env.DAVS_HOME) fs.appendFileSync(require('path').join(process.env.DAVS_HOME, 'upload.log'), JSON.stringify({ file: o.file, caption: o.caption, force: o.forceDocument }) + '\n');
    const m = mk(105 + sent.length, o.caption || 'fayl', { out: true }); sent.push(m); return m;
  }
  async downloadMedia(m, o) { o.progressCallback(100, 200); fs.writeFileSync(o.outputFile, 'DATA' + m.id); }
  async markAsRead(_e, _m, o) { logRead({ maxId: o && o.maxId }); }
  async deleteMessages() {}
  addEventHandler() {}
}
globalThis.__DAVS_TEST_GRAM__ = {
  TelegramClient: Client,
  Api: { auth: { LogOut: class {} } },
  StringSession: class { constructor(s) { this.s = s; } },
  NewMessage: class {},
  Logger: class {},
  LogLevel: { NONE: 0 },
};
