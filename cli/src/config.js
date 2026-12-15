// Constants shared by all davs modules.
import fs from 'node:fs';

// Set by cli/build.mjs for the single-file release build (the key comes from GitHub Secrets, never from git).
/* global __DAVS_VERSION__, __TG_API_ID__, __TG_API_HASH__ */
export const VERSION = typeof __DAVS_VERSION__ !== 'undefined'
  ? __DAVS_VERSION__
  : JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
export const BUILT_IN = typeof __TG_API_ID__ !== 'undefined' && __TG_API_ID__ ? { apiId: __TG_API_ID__, apiHash: __TG_API_HASH__ } : null;

export const PAGE = 20;                    // messages shown when a chat is opened
export const UNREAD_CAP = 100;             // most unread messages fetched for one chat by -open
export const UNREAD_CHATS = 10;            // most chats printed by a bare -unread
export const UNREAD_PER_CHAT = 30;         // most messages per chat printed by a bare -unread
export const NET_TIMEOUT = 20000;
export const MAX_MSG = 4096;               // Telegram's text limit per message
export const BIG_FILE = 300 * 1024 * 1024; // -download asks before fetching more than this
export const MAX_UPLOAD = 2000 * 1024 * 1024; // Telegram's limit for a file (4 GB with Premium)
export const FATAL_LOGIN = /API_ID_INVALID|API_ID_PUBLISHED_FLOOD|AUTH_RESTART|PHONE_NUMBER_BANNED|FLOOD_WAIT/;
