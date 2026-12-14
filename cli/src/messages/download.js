// -download: save photos/videos/files of the open chat by #N.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BIG_FILE } from '../config.js';
import { errText, mediaInfo, formatSize, extForMime, safeFileName } from '../format.js';
import { note, ok, err, ask, progress, endProgress } from '../ui.js';
import { net } from '../client/net.js';
import { connect } from '../client/connect.js';
import { st } from '../state/session.js';
import { needChat, entityOf } from '../chats/select.js';
import { idOf } from './numbering.js';

const defaultDir = () => path.join(os.homedir(), 'Downloads', 'terminalgram');

/** "3 5-7 #9 --dir D:\x" -> { nums, dir } */
function parseDownloadArgs(arg) {
  let dir = '';
  const yes = /(?:^|\s)(?:--yes|-y)(?=\s|$)/i.test(arg);
  arg = arg.replace(/(?:^|\s)(?:--yes|-y)(?=\s|$)/gi, ' ');
  const rest = arg.replace(/(?:^|\s)(?:--dir|-o)\s+(?:"([^"]+)"|(\S+))/i, (_, a, b) => { dir = a || b; return ' '; });
  const nums = [];
  for (const t of rest.split(/[\s,]+/).filter(Boolean)) {
    const m = t.match(/^#?(\d+)(?:-#?(\d+))?$/);
    if (!m) return { error: `tushunarsiz: ${t}` };
    const a = parseInt(m[1], 10);
    const b = m[2] ? parseInt(m[2], 10) : a;
    if (b < a || b - a > 99) return { error: `noto'g'ri oraliq: ${t}` };
    for (let n = a; n <= b; n++) nums.push(n);
  }
  return { nums: [...new Set(nums)], dir, yes };
}

function uniquePath(dir, name) {
  const ext = path.extname(name);
  const stem = name.slice(0, name.length - ext.length);
  let p = path.join(dir, name);
  for (let i = 1; fs.existsSync(p) || fs.existsSync(p + '.part'); i++) p = path.join(dir, `${stem} (${i})${ext}`);
  return p;
}

async function downloadOne(client, m, no, dir) {
  const info = mediaInfo(m);
  const mime = (() => { try { return m.file && m.file.mimeType; } catch { return ''; } })();
  let orig = '';
  try { orig = (m.file && m.file.name) || ''; } catch { /* no name */ }
  const ext = extForMime(mime) || (m.photo ? '.jpg' : '');
  const name = orig
    ? safeFileName(`${no}_${orig}`)
    : safeFileName(`${st.chat.name}_${no}_${m.id}${ext}`, `${info.kind}_${m.id}`);
  const dest = uniquePath(dir, name);
  const part = dest + '.part';
  let last = 0;
  const label = `#${no} ${info.kind}`;
  try {
    await client.downloadMedia(m, {
      outputFile: part,
      progressCallback: (got, total) => {
        const now = Date.now();
        if (now - last < 150) return;
        last = now;
        const g = Number(got); const t = Number(total) || info.size;
        progress(`  ${label}: ${t ? Math.floor((g / t) * 100) + '%' : ''} ${formatSize(g)}${t ? ' / ' + formatSize(t) : ''}`);
      },
    });
    fs.renameSync(part, dest);
  } catch (e) {
    try { fs.rmSync(part, { force: true }); } catch { /* ignore */ }
    throw e;
  } finally { endProgress(); }
  ok(`  ${label} -> ${dest}`);
}

export async function download(arg) {
  if (needChat()) return;
  const { nums, dir, yes, error } = parseDownloadArgs(arg);
  if (error || !nums.length) { note(error || 'davs -download N [N...] [--dir papka] [-y]   (masalan: -download 3  yoki  -download 3-5)'); return; }
  const missing = nums.filter((n) => !idOf(n));
  if (missing.length) { note(`bunday raqamli xabar yo'q: ${missing.map((n) => '#' + n).join(' ')}`); return; }
  const target = dir ? path.resolve(dir) : path.join(defaultDir(), safeFileName(st.chat.name, 'chat'));
  fs.mkdirSync(target, { recursive: true });
  const client = await connect();
  const got = await net(client.getMessages(await entityOf(), { ids: nums.map(idOf) }));
  let done = 0;
  for (let i = 0; i < nums.length; i++) {
    const m = got[i];
    if (!m) { note(`#${nums[i]}: xabar topilmadi (o'chirilgan bo'lishi mumkin)`); continue; }
    const info = mediaInfo(m);
    if (!info || !info.canDownload) { note(`#${nums[i]}: yuklab olinadigan rasm/video/fayl yo'q`); continue; }
    if (info.size > BIG_FILE && !yes) {
      const sure = process.stdin.isTTY && (await ask(`#${nums[i]} ${info.kind} ${formatSize(info.size)}. Yuklansinmi? "ha" deb yozing (yoki -y)`)).toLowerCase() === 'ha';
      if (!sure) { note(`#${nums[i]}: katta fayl o'tkazib yuborildi. Yuklash uchun: davs -download ${nums[i]} -y`); continue; }
    }
    try { await downloadOne(client, m, nums[i], target); done++; } catch (e) { err(`  #${nums[i]}: ${errText(e)}`); }
  }
  note(`${done}/${nums.length} ta yuklandi: ${target}`);
}
