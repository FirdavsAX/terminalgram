// End-to-end test of davs against a fake Telegram client (no account needed).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = path.resolve(import.meta.dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'davs-test-'));
const env = { ...process.env, DAVS_HOME: path.join(tmp, 'cfg'), USERPROFILE: tmp, HOME: tmp, NO_COLOR: '1', TG_API_ID: '12345', TG_API_HASH: 'a'.repeat(32) };
const davs = (...args) => {
  const r = spawnSync(process.execPath, ['--require', path.join(root, 'test/mock-preload.cjs'), path.join(root, 'bin/davs.js'), ...args], { env, encoding: 'utf8' });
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
r = davs('-xyz');
assert.match(r.out, /noma'lum/);
r = davs('-back'); assert.match(r.out, /chat yopildi/);
r = davs('-download', '1'); assert.match(r.out, /avval/);
console.log('davs: all tests passed');
