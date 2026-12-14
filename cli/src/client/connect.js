// Telegram client lifecycle: credentials (env > saved > built-in > asked), login, shutdown.
import os from 'node:os';
import { VERSION, BUILT_IN, FATAL_LOGIN } from '../config.js';
import { errText } from '../format.js';
import { store, encrypted, isValidApiId, isValidApiHash } from '../store.js';
import { note, err, ask, inputClosed } from '../ui.js';
import { st } from '../state/session.js';
import { gram } from './gram.js';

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
