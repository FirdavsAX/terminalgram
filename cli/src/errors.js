// Turns a failure into a user-facing explanation (and clears credentials that are known to be broken).
import { errText } from './format.js';
import { store, clearState } from './store.js';
import { note, err } from './ui.js';

export const keyBroken = (e) => /API_ID_INVALID|API_ID_PUBLISHED_FLOOD/.test(errText(e));
export const sessionDead = (e) => /AUTH_KEY_UNREGISTERED|SESSION_REVOKED/.test(errText(e));

export function explain(e) {
  err(errText(e));
  if (keyBroken(e)) { store.clearAll(); note("api_id/api_hash noto'g'ri yoki ishlamayapti, o'chirildi. Qayta urinib ko'ring."); }
  else if (sessionDead(e)) { store.clearSession(); clearState(); note('sessiya tugagan. davs ni qayta ishga tushirib, qaytadan kiring.'); }
}
