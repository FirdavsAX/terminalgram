// Short message numbers (#N): #1 is the oldest message known for the open chat; the list is in state.json.
import { st } from '../state/session.js';

export const numOf = (id) => (st.chat ? st.chat.ids.indexOf(Number(id)) + 1 : 0);
export const idOf = (n) => (st.chat && st.chat.ids[n - 1]) || 0;

/** Adds message ids to the numbering. Returns true when older ids were inserted (numbers shifted). */
export function track(msgs) {
  const ids = st.chat.ids;
  let shifted = false;
  for (const { id } of msgs) {
    if (ids.includes(id)) continue;
    if (!ids.length || id > ids[ids.length - 1]) ids.push(id);
    else { ids.splice(ids.findIndex((x) => x > id), 0, id); shifted = true; }
  }
  return shifted;
}
