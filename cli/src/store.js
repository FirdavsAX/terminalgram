// Local storage facade. The implementation lives in state/:
//   secrets.js (secure.bin, DPAPI), statefile.js (state.json), lock.js (davs.lock), paths.js.
export { DIR } from './state/paths.js';
export { store, encrypted, isValidApiId, isValidApiHash } from './state/secrets.js';
export { loadState, saveState, clearState } from './state/statefile.js';
export { acquireLock, releaseLock } from './state/lock.js';
