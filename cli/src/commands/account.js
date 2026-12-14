// Account commands: -back, -clear, -version, -logout, -reset, -exit.
import { VERSION } from '../config.js';
import { store, clearState } from '../store.js';
import { note, say, ok, ask } from '../ui.js';
import { net } from '../client/net.js';
import { gram } from '../client/gram.js';
import { connect, shutdown } from '../client/connect.js';
import { st, persist } from '../state/session.js';

export const back = { help: 'chatdan chiqish', local: true, run() { st.chat = null; st.entity = null; persist(); note('chat yopildi'); } };
export const clear = { help: 'ekranni tozalash', local: true, run() { process.stdout.write('\x1b[2J\x1b[3J\x1b[H'); } };
export const version = { help: 'versiya', local: true, run() { say(`davs ${VERSION}`); } };
export const exit = { help: 'chiqish', local: true, run() { /* handled by the REPL */ } };

export const logout = {
  help: 'akkauntdan chiqish',
  async run() {
    const { Api } = await gram();
    try { await net((await connect()).invoke(new Api.auth.LogOut())); } catch { /* session may be dead */ }
    await shutdown(); store.clearSession(); clearState();
    st.chat = null; st.dialogs = [];
    ok('chiqildi.');
  },
};

export const reset = {
  help: "api_id, api_hash va sessiyani o'chirish", offline: true,
  async run() {
    const a = (await ask('api_id, api_hash va sessiya o\'chadi. "ha" deb yozing')).toLowerCase();
    if (a !== 'ha') { note('bekor qilindi'); return; }
    if (st.client) { const { Api } = await gram(); try { await net(st.client.invoke(new Api.auth.LogOut())); } catch { /* ignore */ } }
    await shutdown(); store.clearAll(); clearState();
    st.chat = null; st.dialogs = [];
    ok("o'chirildi.");
  },
};
