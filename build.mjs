import { build } from 'esbuild';
import { readFileSync } from 'fs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

// Node built-ins GramJS imports but never uses in the browser (WebSocket transport).
const empty = ['net', 'tls', 'fs', 'socks', 'node-localstorage', 'http', 'https', 'zlib', 'child_process', 'dns', 'readline', 'worker_threads'];

// Node built-ins GramJS really calls at runtime: they need a working browser polyfill.
// `os` must NOT be empty: TelegramBaseClient calls os.type() / os.release()
// (minified as "uq.default.type is not a function").
const poly = {
  os: 'os-browserify/browser',
  path: 'path-browserify',
  util: 'util',
  assert: 'assert',
  events: 'events',
  stream: 'stream-browserify',
  buffer: 'buffer',
  process: 'process',
  crypto: 'crypto-browserify',
};

// App-wide Telegram API key, injected at build time (GitHub Secrets in CI).
// Never commit it: Telegram blocks api_ids published in public repos (API_ID_PUBLISHED_FLOOD).
// Without it the app falls back to asking each user for their own api_id/api_hash.
const apiId = (process.env.TG_API_ID || '').trim();
const apiHash = (process.env.TG_API_HASH || '').trim().toLowerCase();
if ((apiId || apiHash) && !(/^\d+$/.test(apiId) && /^[a-f0-9]{32}$/.test(apiHash))) {
  console.error('TG_API_ID / TG_API_HASH noto\'g\'ri formatda (api_id raqam, api_hash 32 hex belgi).');
  process.exit(1);
}
console.log(apiId ? 'Telegram API kaliti APK ga joylandi.' : 'TG_API_ID berilmagan: ilova foydalanuvchidan api_id so\'raydi.');

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');

const nodeShims = {
  name: 'node-shims',
  setup(b) {
    b.onResolve({ filter: new RegExp('^(' + empty.map(escape).join('|') + ')$') }, (a) => ({ path: a.path, namespace: 'empty' }));
    b.onLoad({ filter: /.*/, namespace: 'empty' }, () => ({ contents: 'module.exports = {};', loader: 'js' }));
    b.onResolve({ filter: new RegExp('^(' + Object.keys(poly).map(escape).join('|') + ')$') }, async (a) => {
      if (a.pluginData) return undefined;
      return b.resolve(poly[a.path], { resolveDir: process.cwd(), kind: a.kind, pluginData: true });
    });
  },
};

await build({
  entryPoints: ['src/app.js'],
  bundle: true,
  minify: true,
  legalComments: 'none',
  outfile: 'www/app.js',
  platform: 'browser',
  inject: ['src/shim.js'],
  define: {
    global: 'window',
    __APP_VERSION__: JSON.stringify(pkg.version),
    __TG_API_ID__: JSON.stringify(apiId ? Number(apiId) : 0),
    __TG_API_HASH__: JSON.stringify(apiHash),
  },
  plugins: [nodeShims],
  logLevel: 'info',
  target: 'es2020',
});
