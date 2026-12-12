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
const sent = [];
class Client {
  constructor() { this.session = { save: () => 'SESSION' }; }
  async start() {}
  async destroy() {}
  async getDialogs() { return [{ id: 'c1', title: 'Ali', unreadCount: 2, date: NOW, entity: { e: 1 } }, { id: 'c2', title: 'Dilnoza', unreadCount: 0, date: NOW - 999, entity: { e: 2 } }]; }
  async getMessages(_e, o) {
    if (o.ids) return o.ids.map((id) => msgs.find((m) => m.id === id));
    return [...msgs].reverse();
  }
  async sendMessage(_e, o) { const m = mk(105 + sent.length, o.message, { out: true, replyTo: o.replyTo ? { replyToMsgId: o.replyTo } : undefined }); sent.push(m); return m; }
  async downloadMedia(m, o) { o.progressCallback(100, 200); fs.writeFileSync(o.outputFile, 'DATA' + m.id); }
  async markAsRead() {}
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
