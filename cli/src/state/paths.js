// Where davs keeps its files (override with DAVS_HOME).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const WIN = process.platform === 'win32';
export const DIR = process.env.DAVS_HOME
  || (WIN ? path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'terminalgram-cli')
    : path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'terminalgram-cli'));
export const SECURE = path.join(DIR, 'secure.bin');
export const STATE = path.join(DIR, 'state.json');
export const LOCK = path.join(DIR, 'davs.lock');

export function ensureDir() { fs.mkdirSync(DIR, { recursive: true, mode: 0o700 }); }
