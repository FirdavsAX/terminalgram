// Read / unread state. Rule: a chat is marked read ONLY up to the newest message that was actually
// printed (never "everything"), and the request is awaited so a one-shot davs cannot exit before it is sent.
import { note } from '../ui.js';
import { errText } from '../format.js';
import { net } from '../client/net.js';
import { connect } from '../client/connect.js';

/** Marks the chat read up to maxId. Returns true on success; failure is reported, not thrown. */
export async function markReadUpTo(entity, maxId) {
  if (!maxId) return false;
  try {
    // GramJS: clearMentions:true skips its extra ReadMentions call (the flag name is inverted there).
    await net((await connect()).markAsRead(entity, undefined, { maxId, clearMentions: true }));
    return true;
  } catch (e) { note(`o'qilgan deb belgilanmadi: ${errText(e)}`); return false; }
}

/** Messages with id > minId, OLDEST first, at most `limit` (so a cut never skips the oldest unread ones). */
export async function fetchAfter(entity, minId, limit) {
  const r = await net((await connect()).getMessages(entity, { minId, limit, reverse: true }));
  return [...r];
}

/** Newest `limit` messages, oldest first. */
export async function fetchRecent(entity, limit) {
  const r = await net((await connect()).getMessages(entity, { limit }));
  return [...r].reverse();
}

/** Unread messages of a chat, oldest first. Without a known read position, falls back to the newest `count`. */
export async function fetchUnread(entity, { count, readMax }, limit) {
  return readMax ? fetchAfter(entity, readMax, limit) : fetchRecent(entity, Math.min(Math.max(count, 1), limit));
}

export const newestId = (msgs) => msgs.reduce((a, m) => Math.max(a, m.id), 0);
