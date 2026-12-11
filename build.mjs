import { build } from 'esbuild';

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
  define: { global: 'window' },
  plugins: [nodeShims],
  logLevel: 'info',
  target: 'es2020',
});
