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

export function mediaTag(m) {
  if (m.photo) return '[rasm]';
  if (m.video) return '[video]';
  if (m.voice) return '[ovozli]';
  if (m.sticker) return '[stiker]';
  if (m.document) return '[fayl]';
  if (m.media) return '[media]';
  return '';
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
