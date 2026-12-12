// Pure formatting helpers (no DOM, no network).
export const two = (n) => String(n).padStart(2, '0');

export function hhmm(sec) {
  const d = new Date(sec * 1000);
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
}

export function dayKey(sec) { return new Date(sec * 1000).toDateString(); }

export function dayLabel(sec) {
  const d = new Date(sec * 1000);
  const today = new Date();
  const yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'bugun';
  if (d.toDateString() === yesterday.toDateString()) return 'kecha';
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

export function shortTime(sec) {
  if (!sec) return '';
  const d = new Date(sec * 1000);
  if (d.toDateString() === new Date().toDateString()) return hhmm(sec);
  return `${two(d.getDate())}.${two(d.getMonth() + 1)}`;
}

// Strip control chars so a chat title can't break the fixed-width layout.
export function clean(s) { return String(s ?? '').replace(/[\u0000-\u001f\u007f‎‏‪-‮]/g, ' '); }

// Message bodies keep their line breaks and tabs, but lose bidi overrides/isolates
// (U+202A-202E, U+2066-2069) that could visually reverse text, e.g. "fdp.exe".
export function cleanBody(s) {
  return String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '');
}

export function dialogName(d, max = 20) { return clean(d.title || d.name || '?').slice(0, max); }

export function formatSize(n) {
  n = Number(n);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

/** { kind, size, canDownload } for a message's media, or null when it has none. Same as cli/src/format.js. */
export function mediaInfo(m) {
  if (!m.media) return null;
  let kind = 'media';
  if (m.photo) kind = 'rasm';
  else if (m.sticker) kind = 'stiker';
  else if (m.gif) kind = 'gif';
  else if (m.voice) kind = 'ovozli';
  else if (m.videoNote || m.video) kind = 'video';
  else if (m.audio) kind = 'audio';
  else if (m.document) kind = 'fayl';
  let size = 0;
  try { size = Number(m.file && m.file.size) || 0; } catch { /* unknown size */ }
  return { kind, size, canDownload: !!(m.photo || m.document) };
}

export function mediaTag(m) {
  const i = mediaInfo(m);
  if (!i) return '';
  return `[${[i.kind, formatSize(i.size)].filter(Boolean).join(' ')}]`;
}

export function msgText(m) {
  const tag = mediaTag(m);
  const t = cleanBody(m.message);
  return [tag, t].filter(Boolean).join(' ') || '[xabar]';
}

export function senderName(m, fallback = '?') {
  if (m.out) return 'you';
  const s = m.sender;
  const n = s && ([s.firstName, s.lastName].filter(Boolean).join(' ') || s.title || s.username);
  return clean(n || fallback).slice(0, 24);
}

export function errText(e) { return (e && (e.errorMessage || e.message)) || String(e); }

// ---------- file names for /download ----------
const MIME_EXT = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif',
  'video/mp4': '.mp4', 'video/quicktime': '.mov', 'video/webm': '.webm', 'video/x-matroska': '.mkv',
  'audio/ogg': '.ogg', 'audio/mpeg': '.mp3', 'audio/mp4': '.m4a', 'application/pdf': '.pdf',
  'application/zip': '.zip', 'application/x-tgsticker': '.tgs', 'text/plain': '.txt',
};
export const extForMime = (mime) => MIME_EXT[String(mime || '').toLowerCase()] || '';

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/**
 * Turns an untrusted name (the sender chooses it!) into one safe file name: no folders,
 * no "..", no reserved characters or device names, no trailing dots or spaces.
 */
export function safeFileName(name, fallback = 'fayl') {
  let base = String(name ?? '').split(/[\\/]/).pop();
  base = base.replace(/[\u0000-\u001f\u007f-\u009f<>:"|?*\u202a-\u202e\u2066-\u2069]/g, '_').replace(/[. ]+$/, '').trim();
  base = base.replace(/^\.+/, '');   // no hidden files, no ".."
  if (!base) base = fallback;
  const dot = base.lastIndexOf('.');
  const ext = dot > 0 ? base.slice(dot) : '';
  let stem = dot > 0 ? base.slice(0, dot) : base;
  if (RESERVED.test(stem)) stem = '_' + stem;
  return (stem.slice(0, 100) || fallback) + ext.slice(0, 16);
}
