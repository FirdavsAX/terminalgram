// electron-builder config. The web app is NOT copied into desktop/: the already
// built ../www (index.html + app.js from `npm run build` in the repo root) is
// packed as an extra resource, so Android and desktop ship the same files.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const www = path.join(root, 'www');
if (!fs.existsSync(path.join(www, 'app.js'))) {
  throw new Error("www/app.js yo'q: avval repo ildizida `npm run build` qiling.");
}

// Version: APP_VERSION (CI, from the tag) or the root package.json.
const version = process.env.APP_VERSION || require(path.join(root, 'package.json')).version;

module.exports = {
  appId: 'dev.firdavsax.terminalgram',
  productName: 'terminalgram',
  copyright: 'Copyright © FirdavsAX',
  extraMetadata: { version },
  directories: { output: 'dist', buildResources: 'build' },   // build/icon.ico + icon.png: see tools/make-icons.py
  files: ['main.js', 'preload.js', 'package.json'],
  extraResources: [
    { from: www, to: 'www', filter: ['index.html', 'app.js'] },
    { from: path.join(__dirname, 'build', 'icon.png'), to: 'icon.png' },   // window icon (Linux)
  ],
  asar: true,
  electronLanguages: ['en-US'],

  // /update reads the newest GitHub Release (latest.yml / latest-linux.yml). CI only builds
  // here (--publish never); desktop.yml uploads the files, including the .yml, to the release.
  publish: [{ provider: 'github', owner: 'FirdavsAX', repo: 'terminalgram', releaseType: 'release' }],

  win: {
    target: [
      { target: 'nsis', arch: ['x64'] },
      { target: 'portable', arch: ['x64'] },
    ],
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    deleteAppDataOnUninstall: false,
    artifactName: 'terminalgram-${version}-setup.${ext}',
  },
  portable: { artifactName: 'terminalgram-${version}-portable.${ext}' },

  linux: {
    target: [{ target: 'AppImage', arch: ['x64'] }],
    category: 'Network',
    artifactName: 'terminalgram-${version}-linux-${arch}.${ext}',
  },
};
