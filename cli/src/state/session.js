// Runtime state of one davs process. This is the ONLY owner of `st`; other modules import it.
// Each davs call is a separate process, so the parts that must survive are saved to state.json by persist().
import { loadState, saveState } from './statefile.js';

const saved = loadState();

export const st = {
  client: null,
  repl: false,
  dialogs: saved.dialogs,   // [{ id, name, unread, date }] as numbered by the last /chats
  chat: saved.chat || null, // { id, name, ids, info, oldest, lastIn, lastOwn } for the open chat
  entity: null,             // resolved Telegram entity of the open chat (per process)
  shown: new Set(),         // message ids already printed for the open chat (per process)
  day: '',                  // day of the last printed message (for the "── date ──" separator)
};

// Quoted-message snippets stay in memory only: state.json holds chat names and ids, never message text.
export const persist = () => {
  try { saveState({ dialogs: st.dialogs, chat: st.chat && { ...st.chat, info: {} } }); } catch { /* not critical */ }
};

export const sameId = (a, b) => a != null && b != null && String(a) === String(b);
