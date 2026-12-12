// Release build: one self-contained dist/davs.cjs (GramJS included), optionally with the
// Telegram API key baked in. Then `node build.mjs --exe` turns it into a single davs.exe
// (Node "single executable application"), so users need neither Node nor npm.
//
//   TG_API_ID / TG_API_HASH  injected at build time (GitHub Secrets in CI). NEVER commit them:
//                            Telegram blocks api_ids published in public repos.
//   --exe-only               only the exe step, from an existing dist/davs.cjs (needs no secrets)
//   APP_VERSION              version string (CI: from the tag); default: package.json
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname;
const pkg = JSON.parse(fs.readFileSync(path.join(here, 'package.json'), 'utf8'));
const version = process.env.APP_VERSION || pkg.version;
const apiId = (process.env.TG_API_ID || '').trim();
const apiHash = (process.env.TG_API_HASH || '').trim().toLowerCase();
if ((apiId || apiHash) && !(/^\d+$/.test(apiId) && /^[a-f0-9]{32}$/.test(apiHash))) {
  console.error("TG_API_ID / TG_API_HASH noto'g'ri formatda (api_id raqam, api_hash 32 hex belgi).");
  process.exit(1);
}
const exeOnly = process.argv.includes('--exe-only');   // CI: no secrets in the environment of this step
if (!exeOnly) console.log(apiId ? 'Telegram API kaliti joylandi.' : "TG_API_ID berilmagan: davs foydalanuvchidan api_id so'raydi.");

const dist = path.join(here, 'dist');
fs.mkdirSync(dist, { recursive: true });

if (!exeOnly) {
await build({
  entryPoints: [path.join(here, 'bin/davs.js')],
  outfile: path.join(dist, 'davs.cjs'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  minify: true,
  legalComments: 'none',
  // Native speedups of the websocket packages: use their pure JS fallbacks (no .node files in the exe).
  alias: {
    bufferutil: path.join(here, 'node_modules/bufferutil/fallback.js'),
    'utf-8-validate': path.join(here, 'node_modules/utf-8-validate/fallback.js'),
  },
  logLevel: 'warning',
  define: {
    __DAVS_VERSION__: JSON.stringify(version),
    __TG_API_ID__: JSON.stringify(apiId ? Number(apiId) : 0),
    __TG_API_HASH__: JSON.stringify(apiHash),
    'import.meta.url': '"file:///davs"',
  },
});
console.log(`dist/davs.cjs (${version})`);
}

if (process.argv.includes('--exe') || exeOnly) {
  const run = (cmd, args) => {
    const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: here, shell: false });
    if (r.status !== 0) { console.error(`${cmd} ${args.join(' ')} xato bilan tugadi`); process.exit(1); }
  };
  const cfg = path.join(dist, 'sea-config.json');
  fs.writeFileSync(cfg, JSON.stringify({ main: path.join(dist, 'davs.cjs'), output: path.join(dist, 'sea.blob'), disableExperimentalSEAWarning: true }));
  run(process.execPath, ['--experimental-sea-config', cfg]);
  const exe = path.join(dist, process.platform === 'win32' ? 'davs.exe' : 'davs');
  fs.copyFileSync(process.execPath, exe);
  run(process.execPath, [path.join(here, 'node_modules/postject/dist/cli.js'), exe, 'NODE_SEA_BLOB', path.join(dist, 'sea.blob'),
    '--sentinel-fuse', 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2']);
  console.log(`${path.relative(here, exe)} tayyor`);
}
