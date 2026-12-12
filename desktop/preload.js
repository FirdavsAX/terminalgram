// The only bridge between the page and Electron. Exposes a small synchronous
// key/value store (encrypted in the main process) that src/storage.js uses
// instead of localStorage when it runs on desktop.
const { contextBridge, ipcRenderer } = require('electron');

const arg = (name) => {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3) : '';
};

contextBridge.exposeInMainWorld('terminalgramDesktop', {
  system: arg('tg-system'),
  store: {
    get: (k) => ipcRenderer.sendSync('store:get', k),
    set: (k, v) => ipcRenderer.sendSync('store:set', k, v),
    del: (k) => ipcRenderer.sendSync('store:del', k),
    info: () => ipcRenderer.sendSync('store:info'),
  },
  // Called after the computer wakes up or the screen is unlocked. The callback gets
  // no arguments: the IPC event object never reaches the page.
  onResume: (cb) => {
    if (typeof cb === 'function') ipcRenderer.on('power:resume', () => cb());
  },
});
