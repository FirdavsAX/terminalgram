// End-to-end test of davs against a fake Telegram client (no account needed).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = path.resolve(import.meta.dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'davs-test-'));
const env = { ...process.env, DAVS_HOME: path.join(tmp, 'cfg'), USERPROFILE: tmp, HOME: tmp, NO_COLOR: '1', TG_API_ID: '12345', TG_API_HASH: 'a'.repeat(32) };
const davs = (...args) => davsIn('', ...args);
const davsIn = (input, ...args) => run(env, input, args);
const run = (e, input, args) => {
  const r = spawnSync(process.execPath, ['--require', path.join(root, 'test/mock-preload.cjs'), path.join(root, 'bin/davs.js'), ...args], { env: e, encoding: 'utf8', input });
  return { out: r.stdout + r.stderr, code: r.status };
};

let r = davs('-chats');
assert.match(r.out, /Ali/); assert.match(r.out, /\+2/); assert.equal(r.code, 0);

r = davs('-open', '1');
assert.match(r.out, /#1/); assert.match(r.out, /\[rasm 239 KB\]/); assert.match(r.out, /\[video 11\.8 MB\]/);
assert.match(r.out, /↳ #1 Ali: salom/); assert.ok(!r.out.includes('\u001b'), 'escape codes must be stripped');

// numbering survives between runs
const dir = path.join(tmp, 'dl');
r = davs('-download', '2', '3', '--dir', dir);
assert.equal(r.code, 0, r.out);
const files = fs.readdirSync(dir).sort();
assert.equal(files.length, 2, files.join());
assert.ok(files.every((f) => !/[:\\/]/.test(f) && !f.endsWith('.part')), 'safe file names: ' + files.join());
assert.ok(files.some((f) => f.endsWith('.jpg')));
assert.equal(fs.readFileSync(path.join(dir, files.find((f) => f.endsWith('.jpg'))), 'utf8'), 'DATA102');

r = davs('-download', '1');
assert.match(r.out, /yuklab olinadigan/);
r = davs('-download', '9');
assert.match(r.out, /yo'q/);
r = davs('-download', '2-3', '--dir', dir);
assert.equal(fs.readdirSync(dir).length, 4, 'no overwrite');
r = davs('-download', '2');   // default dir under Downloads
assert.ok(fs.existsSync(path.join(tmp, 'Downloads', 'terminalgram')));

r = davs('-send', '2', 'Salom dunyo');
assert.match(r.out, /you/); assert.match(r.out, /Salom dunyo/);
r = davs('-reply', '1', 'xo\'p');
assert.match(r.out, /↳ #\d Ali: salom/);
// ---- -upload ----
const up = path.join(tmp, 'my file.txt'); fs.writeFileSync(up, 'hello');
r = davs('-upload', `"${up}"`, 'izoh', 'matni'); assert.equal(r.code, 0, r.out); assert.match(r.out, /my file\.txt \(5 B\): yuborildi/);
let ul = fs.readFileSync(path.join(tmp, 'cfg', 'upload.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
assert.equal(ul[0].file, up); assert.equal(ul[0].caption, 'izoh matni'); assert.equal(ul[0].force, true);
r = davs('-upload', '-g', `"${up}"`); assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, 'cfg', 'upload.log'), 'utf8').trim().split('\n').pop()).force, true, 'non-media stays a document');
r = davs('-upload', path.join(tmp, 'yoq.bin')); assert.match(r.out, /topilmadi/);
r = davs('-upload', tmp); assert.match(r.out, /fayl emas/);
r = davs('-upload', '2', `"${up}"`); assert.match(r.out, /→ Dilnoza/);
r = davs('-upload'); assert.match(r.out, /davs -upload/);
r = davs('-xyz');
assert.match(r.out, /noma'lum/);
r = davs('-back'); assert.match(r.out, /chat yopildi/);
r = davs('-download', '1'); assert.match(r.out, /avval/);
r = davs('-upload', 'x.txt'); assert.match(r.out, /avval/);

// ---- hardening ----
r = davs('-chats'); assert.match(r.out, /2 ta o'qilmagan, 2 ta chat/);
// open by name; ambiguous and missing names explain themselves
r = davs('-open', 'dil'); assert.match(r.out, /Dilnoza/); assert.equal(r.code, 0);
r = davs('-open', 'zzz'); assert.match(r.out, /nomli chat yo'q/);
r = davs('-open'); assert.match(r.out, /Dilnoza/, 'argumentless -open reopens the open chat');
// one-shot sends show the recipient
r = davs('-send', '1', 'Salom'); assert.match(r.out, /→ Ali/);
// "--" sends a literal text that starts with a number to the open chat
r = davs('-send', '--', '2', 'dona olma'); assert.match(r.out, /→ Ali/); assert.match(r.out, /2 dona olma/);
// text from stdin: no quoting needed for & | < > %
r = davsIn('a & b | c < d > e %PATH%\n', '-send', '1'); assert.match(r.out, /a & b \| c < d > e %PATH%/, 'code ' + r.code + ' out ' + JSON.stringify(r.out));
// message text is never written to state.json
const state = fs.readFileSync(path.join(tmp, 'cfg', 'state.json'), 'utf8');
assert.ok(!state.includes('salom') && !state.includes('Salom'), 'state.json must not hold message text');
// a corrupted state file is ignored instead of crashing
fs.writeFileSync(path.join(tmp, 'cfg', 'state.json'), JSON.stringify({ dialogs: [null, { id: 1 }, 'x'], chat: 5 }));
r = davs('-chats'); assert.match(r.out, /Ali/); assert.equal(r.code, 0);
// a lock held by a live process is respected, a stale one is replaced
fs.writeFileSync(path.join(tmp, 'cfg', 'davs.lock'), String(process.pid));
r = davs('-chats'); assert.equal(r.code, 1); assert.match(r.out, /allaqachon ishlayapti/);
fs.writeFileSync(path.join(tmp, 'cfg', 'davs.lock'), '999999');
r = davs('-chats'); assert.equal(r.code, 0);
// a long message is split in pieces under Telegram's 4096 limit
const { chunks } = await import('../src/messages/send.js');
const long = ('so\'z '.repeat(2000)).trim();
const parts = chunks(long);
assert.ok(parts.length >= 3 && parts.every((p) => p.length <= 4096), parts.map((p) => p.length).join());
assert.equal(parts.join(' ').replace(/\s+/g, ' '), long);
assert.deepEqual(chunks('qisqa'), ['qisqa']);
// ---- unread / read state ----
const readLog = (home) => {
  try { return fs.readFileSync(path.join(home, 'read.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l).maxId); } catch { return []; }
};
// -unread alone: fresh home, no -chats first. Prints the unread messages and marks read up to the newest printed one.
const home2 = path.join(tmp, 'cfg2');
const env2 = { ...env, DAVS_HOME: home2, DAVS_MOCK_STATEFUL: '1' };
r = run(env2, '', ['-unread']);
assert.equal(r.code, 0, r.out);
assert.match(r.out, /── 2 ta yangi ──/); assert.match(r.out, /\[rasm 239 KB\]/); assert.match(r.out, /\[video 11\.8 MB\]/);
assert.ok(!/ali #\d\nsalom/.test(r.out), 'the already read message 101 is not printed as unread');
assert.deepEqual(readLog(home2), [104], 'marked read up to the newest printed message, awaited before exit');
// the chat stays open, so #N works right away
r = run(env2, '', ['-reply', '1', "xo'p"]); assert.match(r.out, /↳ #1 Ali: \[rasm/);
// everything is read now: -open shows the recent messages without a divider; refresh prints only what is new
r = run(env2, '', ['-open', '1']); assert.ok(!/ta yangi/.test(r.out), 'nothing unread, no divider');
r = run(env2, '', ['-open']); assert.match(r.out, /yangi xabar yo'q/); assert.ok(!/salom/.test(r.out), 'refresh must not reprint old messages');
// -open marks read up to what it printed: 2 unread -> divider, then marked
const env4 = { ...env, DAVS_HOME: path.join(tmp, 'cfg4'), DAVS_MOCK_STATEFUL: '1' };
r = run(env4, '', ['-open', '1']); assert.match(r.out, /── 2 ta yangi ──/);
assert.deepEqual(readLog(path.join(tmp, 'cfg4')), [104]);
// 45 unread in one chat: -unread shows 30 (oldest first) and marks only those; the rest stays unread
const env3 = { ...env, DAVS_HOME: path.join(tmp, 'cfg3'), DAVS_MOCK: 'bulk', DAVS_MOCK_STATEFUL: '1' };
r = run(env3, '', ['-unread']);
assert.match(r.out, /── 30 ta yangi ──/); assert.match(r.out, /bulk 201/); assert.match(r.out, /bulk 230/); assert.ok(!/bulk 231/.test(r.out));
assert.match(r.out, /yana o'qilmagan/); assert.deepEqual(readLog(path.join(tmp, 'cfg3')), [230], 'never marked read beyond what was printed');
r = run(env3, '', ['-open', '1']);
assert.match(r.out, /── 15 ta yangi ──/); assert.match(r.out, /bulk 245/); assert.equal(readLog(path.join(tmp, 'cfg3')).at(-1), 245);
console.log('davs: all tests passed');
