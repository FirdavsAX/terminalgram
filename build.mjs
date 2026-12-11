import { build } from 'esbuild';
const empty = ['net','tls','fs','os','socks','node-localstorage','http','https','zlib','child_process','dns','readline','worker_threads'];
const poly = { path: 'path-browserify', util: 'util', assert: 'assert', events: 'events', stream: 'stream-browserify', buffer: 'buffer', process: 'process', crypto: 'crypto-browserify' };
const plugin = {
  name: 'node-shims',
  setup(b) {
    b.onResolve({ filter: new RegExp('^(' + empty.join('|') + ')$') }, (a) => ({ path: a.path, namespace: 'empty' }));
    b.onLoad({ filter: /.*/, namespace: 'empty' }, () => ({ contents: 'module.exports = {};', loader: 'js' }));
    b.onResolve({ filter: new RegExp('^(' + Object.keys(poly).join('|') + ')$') }, async (a) => { if (a.pluginData) return; const r = await b.resolve(poly[a.path], { resolveDir: process.cwd(), kind: a.kind, pluginData: true }); return r; });
  },
};
await build({ entryPoints: ['src/app.js'], bundle: true, minify: true, outfile: 'www/app.js', platform: 'browser', inject: ['src/shim.js'], define: { global: 'window' }, plugins: [plugin], logLevel: 'info', target: 'es2020' });
