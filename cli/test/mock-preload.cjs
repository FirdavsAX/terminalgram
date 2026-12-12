// Replaces the "telegram" packages with an in-memory fake, so davs can be tested without an account.
const Module = require('module');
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
const fake = {
  telegram: { TelegramClient: Client, Api: { auth: { LogOut: class {} } } },
  'telegram/sessions': { StringSession: class { constructor(s) { this.s = s; } } },
  'telegram/events': { NewMessage: class {} },
  'telegram/extensions': { Logger: class {} },
  'telegram/extensions/Logger': { LogLevel: { NONE: 0 } },
};
const load = Module._load;
Module._load = function (req, ...r) { return fake[req] || load.call(this, req, ...r); };
