// GramJS is loaded on demand (local commands like -help stay instant). Written as static
// import() calls so the bundler can include it. The packages are CommonJS without an exports map.
let gramMod = null;

export async function gram() {
  if (gramMod) return gramMod;
  if (globalThis.__DAVS_TEST_GRAM__) return (gramMod = globalThis.__DAVS_TEST_GRAM__);   // test seam: fake client
  const pick = (m) => m.default ?? m;
  const t = pick(await import('telegram'));
  gramMod = {
    TelegramClient: t.TelegramClient,
    Api: t.Api,
    StringSession: pick(await import('telegram/sessions/index.js')).StringSession,
    Logger: pick(await import('telegram/extensions/index.js')).Logger,
    LogLevel: pick(await import('telegram/extensions/Logger.js')).LogLevel,
    NewMessage: pick(await import('telegram/events/index.js')).NewMessage,
  };
  return gramMod;
}
