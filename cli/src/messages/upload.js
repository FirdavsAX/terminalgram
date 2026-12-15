// -upload: send a file from disk to the open chat (or chat N).
import fs from 'node:fs';
import path from 'node:path';
import { MAX_UPLOAD } from '../config.js';
import { errText, formatSize } from '../format.js';
import { note, ok, progress, endProgress } from '../ui.js';
import { connect } from '../client/connect.js';
import { st } from '../state/session.js';
import { needChat, entityOf } from '../chats/select.js';
import { showMsgs } from './render.js';

const MEDIA = /\.(jpe?g|png|webp|mp4|mov|mkv|webm)$/i;

/** '[-g] "C:\a b.pdf" izoh' / '[-g] C:\a.pdf izoh' -> { file, caption, gallery } (file '' when missing) */
export function parseUploadArgs(arg) {
  let rest = arg.trim();
  const gallery = /^(?:-g|--gallery)(?=\s|$)/i.test(rest);
  if (gallery) rest = rest.replace(/^\S+\s*/, '');
  const q = rest.match(/^"([^"]+)"\s*([\s\S]*)$/);
  if (q) return { file: q[1], caption: q[2].trim(), gallery };
  const m = rest.match(/^(\S+)\s*([\s\S]*)$/);
  return m ? { file: m[1], caption: m[2].trim(), gallery } : { file: '', caption: '', gallery };
}

/** Sends the file at `file` to the open chat. */
export async function upload(arg, replyTo) {
  if (needChat()) return;
  const { file, caption, gallery } = parseUploadArgs(arg);
  if (!file) { note('davs -upload [-g] fayl_yo\'li [izoh]   (yo\'lda bo\'sh joy bo\'lsa "qo\'shtirnoq" ichida)'); return; }
  const full = path.resolve(file);
  let stat;
  try { stat = fs.statSync(full); } catch { note(`fayl topilmadi: ${full}`); return; }
  if (!stat.isFile()) { note(`bu fayl emas: ${full}`); return; }
  if (!stat.size) { note("bo'sh fayl yuborilmaydi"); return; }
  if (stat.size > MAX_UPLOAD) { note(`fayl katta: ${formatSize(stat.size)} (eng ko'pi ${formatSize(MAX_UPLOAD)})`); return; }
  const client = await connect();
  const entity = await entityOf();
  const label = `${path.basename(full)} (${formatSize(stat.size)})`;
  if (!st.repl) note(`→ ${st.chat.name}`);
  let last = 0;
  let m;
  try {
    // A path is streamed from disk by GramJS; no net() timeout, since big files take long.
    m = await client.sendFile(entity, {
      file: full,
      caption: caption || undefined,
      replyTo,
      forceDocument: !(gallery && MEDIA.test(full)),
      progressCallback: (p) => {
        const now = Date.now();
        if (now - last < 150) return;
        last = now;
        progress(`  ${label}: ${Math.floor(Number(p) * 100)}%`);
      },
    });
  } catch (e) {
    endProgress();
    note(`${label}: yuborilmadi (${errText(e)})`);
    process.exitCode = 1;
    return;
  }
  endProgress();
  ok(`  ${label}: yuborildi`);
  if (m) await showMsgs([m]);
}
