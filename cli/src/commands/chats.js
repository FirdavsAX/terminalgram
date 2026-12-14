import { loadDialogs, printDialogs } from '../chats/dialogs.js';
import { st } from '../state/session.js';

export const chats = { help: "chatlar ro'yxati", async run() { await loadDialogs(); printDialogs(st.dialogs); } };
