# Web ilova (`src/` + `www/`)

Android va desktop ikkalasi ham shu ilovani ishlatadi. Bu yerdagi o'zgarish ikkala platformaga ham tushadi.

## Fayllar

| Fayl | Vazifasi |
| --- | --- |
| `src/app.js` | holat (`state`), login, buyruqlar (`COMMANDS`), ulanish nazorati, xabar raqamlari |
| `src/upload.js` | `/upload`: tizim fayl tanlagichi (`<input type=file>`, plagin/ruxsat kerak emas), fayl ≤ 200 MB xotirada, `sendFile` bilan yuboriladi |
| `src/download.js` | yuklangan faylni saqlash: Android'da Capacitor Filesystem (`Documents/terminalgram/<chat>/`), brauzer/desktop'da `<a download>` |
| `src/update.js` | `/update`, `/version`, ishga tushishdagi reliz tekshiruvi (faqat Android; native qismi `UpdaterPlugin.java`, qarang [mobile.md](mobile.md)) |
| `src/term.js` | terminal UI: chiqish logi, prompt, kiritish, buyruq tarixi, xabar tugmalari, holat qatori |
| `src/format.js` | sof formatlash: vaqt, ism, media belgisi, matnni tozalash (DOM ham, tarmoq ham yo'q) |
| `src/storage.js` | `api_id`/`api_hash`/sessiyani saqlash: Android'da `localStorage`, desktop'da `window.terminalgramDesktop.store` |
| `src/shim.js` | brauzerda `Buffer`, `process`, `global` (GramJS uchun) |
| `www/index.html` | yagona sahifa: CSP, barcha CSS, `#stat`, `#out`, `#bar`, `#chips` |
| `build.mjs` | esbuild: `src/app.js` → `www/app.js` (minify, Node modullari uchun polyfill/bo'sh modul) |

`www/app.js` build natijasi, git'da saqlanmaydi.

## Build

```bash
npm ci
npm run build   # TG_API_ID / TG_API_HASH env bo'lsa, kalit bundle'ga joylanadi
```

- `build.mjs` `__APP_VERSION__` (package.json'dan), `__TG_API_ID__`, `__TG_API_HASH__` ni `define` qiladi. Kalit berilmasa `BUILT_IN = null` bo'ladi va ilova foydalanuvchidan `api_id`/`api_hash` so'raydi.
- GramJS Node modullarini import qiladi. `net`, `tls`, `fs`… bo'sh modul bilan almashtiriladi. `os`, `crypto`, `stream`… esa ishlaydigan polyfill bilan almashtiriladi. **`os` ni bo'sh qilmang**: GramJS `os.type()` ni chaqiradi (xato: `uq.default.type is not a function`).

## Ishga tushish oqimi (`main()`)

1. Kalit: `BUILT_IN` → saqlangan kalit → `askCreds()`.
2. `new TelegramClient(StringSession, apiId, apiHash, { connectionRetries: Infinity, useWSS: true, … })`.
3. `client.start({ phoneNumber, phoneCode, password, onError })`. Savollar `term.ask()` orqali beriladi. `FATAL_LOGIN` xatolarida qayta urinilmaydi.
4. Muvaffaqiyatli logindan **keyin** kalit va sessiya saqlanadi, shuning uchun noto'g'ri kalit xotirada qolmaydi.
5. `state.ready = true`. Keyin `NewMessage` handler ulanadi, `setInterval(watchLink, 2000)` va `online`/`offline` hodisalari ishga tushadi, so'ng `/chats` bajariladi.
6. `main().catch`: `API_ID_INVALID` → kalitlar o'chiriladi; `AUTH_KEY_UNREGISTERED|SESSION_REVOKED` → sessiya o'chiriladi.

## Buyruqlar

`COMMANDS` obyekti. Har bir buyruqda `help` bo'ladi, ixtiyoriy ravishda `args`, `local` va `offline` ham bo'lishi mumkin.

| Buyruq | Izoh |
| --- | --- |
| `/help`, `/back`, `/clear` | `local: true`: tarmoqsiz, oldingi buyruq bajarilayotgan paytda ham ishlaydi |
| `/chats`, `/unread` | `getDialogs({ limit: 30 })` |
| `/open N \| ism` | N-chat (yoki nomida `ism` bor yagona chat; aynan mos kelgani ustun), oxirgi `PAGE = 20` xabar, so'ng o'qilgan deb belgilanadi |
| `/send matn` yoki oddiy matn | ochiq chatga yuborish; 4096 belgidan uzuni `chunks()` bilan bo'linadi, javob faqat birinchi bo'lakda |
| `/download N...` | `#N` media'ni yuklab olish (pastga qarang) |
| `/reply [N] matn` | `#N` ga javob; N bo'lmasa oxirgi kelgan xabarga |
| `/delete [N...]` | `#N` ni o'chirish (tasdiq: `ha` = hamma uchun, `men` = faqat menda); N bo'lmasa oxirgi o'z xabaringiz |
| `/search so'z`, `/more` | qidirish, eskiroq xabarlar |
| `/logout`, `/reset` | chiqish; `/reset` `offline: true` va kalitlarni ham o'chiradi |

`exec(input)` tartibi:
0. `-open 2` → `/open 2`, faqat `COMMANDS` da bor nom bo'lsa (`-5 daraja` oddiy matn bo'lib qoladi). Ekranga foydalanuvchi yozgani chiqadi.
1. `busy` bo'lsa, faqat `local` buyruqlar o'tadi.
2. Noma'lum buyruq rad etiladi.
3. `local` buyruq darhol bajariladi.
4. `state.ready` / `state.online` tekshiriladi.
5. `busy = true`, buyruq bajariladi, `finally` da `busy = false`.

**Yangi buyruq qo'shganda:** `COMMANDS` ga yozing. Tarmoq chaqiruvlarini `net()` ga o'rang. Asinxron kutishdan keyin `if (state.cur !== d) return;` bilan chat almashmaganini tekshiring. README'dagi jadvalni yangilang.

## `/download`

- `parseNums()`: `3 5-7 #9`, oraliq 100 tadan oshmaydi. Mavjud bo'lmagan `#N` rad etiladi.
- `getMessages({ ids })` `net()` ichida, lekin yuklashning o'zi `net()` dan **tashqarida** (katta fayl 20 s da tugamaydi). O'rniga `fetchMedia()` 60 s yangi bayt kelmasa to'xtaydi.
- Yuklash `dlQueue` da fonda, bitta-bittadan ketadi: buyruq `busy` ni darhol bo'shatadi.
- Faqat `photo`/`document` (`mediaInfo().canDownload`). 100 MB dan katta — `ha` tasdig'i; Android'da 500 MB dan kattasi rad etiladi (fayl butunligicha xotirada turadi, keyin 3 MB bo'laklab base64 orqali yoziladi).
- Fayl nomini jo'natuvchi tanlaydi: `safeFileName()` papka, `..`, yashirin nuqta, `<>:"|?*`, bidi va boshqaruv belgilarini, `CON/NUL` ni tozalaydi. Mavjud fayl ustiga yozilmaydi (`nom (1).ext`). Avval `.part` yoziladi, keyin `rename`; xatoda `.part` o'chiriladi.
- Fayl hech qachon avtomatik ochilmaydi. `cli/src/format.js` dagi `mediaInfo`/`safeFileName` bilan bir xil saqlang.

## Ulanish va tarmoq uzilishi

GramJS uzilishni o'zi tiklaydi, lekin buni UI'ga bildirmaydi. Eski versiyada (`connectionRetries: 5`) u urinishdan to'xtab qolardi va har bir buyruqqa faqat "kuting…" chiqardi. Hozirgi himoya:

- `connectionRetries: Infinity`.
- **`net(p)`**: har bir tarmoq chaqiruviga `NET_TIMEOUT = 20000` ms chegara qo'yadi. Vaqt o'tsa `NetTimeout` xatosi chiqadi va `busy` bo'shaydi. Yangi tarmoq chaqiruvlarini **har doim** `net()` ga o'rang.
- **`send()`**: vaqt tugasa ham so'rov keyinroq ketishi mumkin. Shunda xabar baribir ko'rsatiladi va "kechikkan xabar yuborildi" deb yoziladi.
- **`watchLink()`** (har 2 s): `linkUp()` sender holatidan aniqlanadi. Natija `state.online` ga yoziladi, holat qatorida "ulanmoqda…" ko'rinadi. Sender urinishdan to'xtagan bo'lsa, 10 s dan keyin `client.connect()` chaqiriladi.
- **`onNetworkBack()`** (`online` hodisasi): eski socket "tirik" ko'rinsa ham `sender.reconnect()` bilan yangisini ochadi.
- **`catchUp()`**: qayta ulangach o'qilmaganlar sonini yangilaydi va ochiq chatdagi `minId: newestId` dan keyingi xabarlarni oladi. `state.shown` takror chiqishdan saqlaydi.
- `_sender` ichki maydonlari (`isConnected()`, `isReconnecting`, `isConnecting`) GramJS'ning ochiq API'si emas. GramJS versiyasini yangilaganda shularni tekshiring.

## Qisqa xabar raqamlari (`#N`)

Telegram ID'lari uzun (`#184523`), shuning uchun ochiq chatda qisqa raqamlar ishlatiladi:

- `state.ids` tartiblangan haqiqiy ID'lar ro'yxati. Telegram'da ID vaqt bilan o'sadi, shuning uchun **`#1` yuklangan eng eski xabar**. `numOf(id)` va `idOf(n)` bir-biriga o'giradi.
- `track(msgs)` yangi ID'larni joyiga qo'yadi. Eskiroq ID qo'shilsa (`/more`, `/search`), `true` qaytaradi. Shunda `term.renumber(numOf)` ekrandagi barcha `#N` va `↳ #N` larni joyida yangilaydi.
- Raqamlar faqat `/open` da noldan boshlanadi.
- Ekranga chiqarish `showMsgs()` → `render()` → `term.msg(m, name, { no, reply })` orqali bo'ladi. `term.msg` ni to'g'ridan-to'g'ri chaqirmang, aks holda raqam va javob qatori yo'qoladi.
- **Javob qatori**: `↳ #N Ism: matn…`, matn 40 belgigacha qisqartiriladi (`snippet`). Matn `state.info` dan olinadi. U yerda bo'lmasa, `replyWait` ga tushadi va `loadQuotes()` hammasini bitta `getMessages({ ids })` so'rovi bilan yuklaydi.
- `/reply` va `/delete` foydalanuvchidan faqat qisqa raqam oladi. Mavjud bo'lmagan raqam rad etiladi, haqiqiy ID qabul qilinmaydi. O'chirish tasdig'ida xabar matni ko'rsatiladi.
- Xabarni bosganda `term.onMessageAction(action, realId)` chaqiriladi. `app.js` uni `numOf` orqali `/reply N `, `/download N` yoki `/delete N` ga aylantiradi. `⬇ yuklash` tugmasi faqat `data-media` bor (yuklab olinadigan) xabarda chiqadi.

## UI (`term.js`, `www/index.html`)

- Barcha matn `el(tag, cls, text)` → `textContent` orqali chiqadi.
- `term.ask(label, { secret, mode })` prompt'ni almashtiradi va javobni Promise sifatida qaytaradi. Javoblar tarixga tushmaydi.
- Buyruq tarixi `↑`/`↓` bilan ishlaydi, faqat xotirada saqlanadi (100 ta). `finePointer` (sichqoncha) bo'lsa, fokus doim kirish maydonida turadi. Telefonda bunday qilinmaydi, chunki klaviatura ochilib ketadi.
- `#out` 1500 elementdan oshsa, eski qatorlar o'chiriladi.
- **Moslashuvchan joylashuv**:
  - shrift `clamp(12px, 3.4vw, 15px)`;
  - yon chekinish `--pl`/`--pr` = `max(16px, env(safe-area-inset-*), var(--safe-area-inset-*))` (notch);
  - `overflow-x: hidden`;
  - chatlar ro'yxati flex qatorlar (`.ix .grow .un .tm`), uzun nom `…` bilan, eng ko'pi 64ch;
  - `/help` uchun `.hl` flex-wrap;
  - ajratgich chiziq CSS bilan kesiladi.
- Ranglar `:root` o'zgaruvchilarida (`--bg`, `--fg`, `--dim`, `--ac`, `--me`, `--nm`, `--err` …).

## Xavfsizlik

- **CSP**: `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src wss://*.web.telegram.org; …`. Yangi tashqi manba qo'shmang. Inline `<script>` ishlamaydi.
- **Matnni tozalash**: `clean()` sarlavhalar uchun (boshqaruv belgilari va bidi belgilarini bo'shliqqa almashtiradi). `cleanBody()` xabar matni uchun (`U+202A–202E`, `U+2066–2069` va boshqaruv belgilarini olib tashlaydi, `\n` va `\t` qoladi). Tashqaridan kelgan har qanday matn shulardan biri orqali o'tishi kerak.
- **Saqlash**: kalit va sessiya faqat muvaffaqiyatli logindan keyin saqlanadi. Android'da `localStorage` shifrlanmagan: u ilovaning yopiq papkasida turadi va zaxira nusxasi o'chirilgan. Desktop'da OS kalitlar ombori ishlatiladi (`store.encrypted()`).
- **Ma'lum cheklovlar**:
  - chat ochilganda va yangi xabar kelganda xabarlar avtomatik o'qilgan bo'ladi (`markAsRead`);
  - bundle'dagi `api_hash` APK'dan chiqarib olinishi mumkin. Bu ochiq mijozlarning tabiiy cheklovi.

## Sinash (Telegram akkauntisiz)

`telegram` paketini soxta (mock) mijoz bilan almashtirib, ilovani brauzerda to'liq sinash mumkin:

1. `mock.js` yozing. U `TelegramClient`, `StringSession`, `NewMessage`, `Logger`, `LogLevel`, `Api` ni eksport qilishi kerak.
   - `TelegramClient` da quyidagilar bo'lishi kerak: `start`, `connect`, `destroy`, `invoke`, `addEventHandler`, `getDialogs`, `getMessages({ limit, offsetId, ids, search, minId })`, `sendMessage`, `deleteMessages`, `markAsRead`.
   - Shuningdek `session.save()` va `_sender = { isConnected: () => true, isReconnecting: false, isConnecting: false, reconnect() {} }` kerak.
   - Kiruvchi xabarni sinash uchun handler'ni `window` ga chiqarib qo'ying.
2. Repodan tashqaridagi papkaga yig'ing:
   ```js
   build({
     entryPoints: ['src/app.js'], bundle: true, outfile: OUT + '/www/app.js', platform: 'browser',
     define: { __APP_VERSION__: '"test"', __TG_API_ID__: '1', __TG_API_HASH__: '"x"' },
     plugins: [{ name: 'mock', setup(b) { b.onResolve({ filter: /^telegram/ }, () => ({ path: MOCK })); } }],
   });
   ```
   `www/index.html` ni ham o'sha papkaga nusxalang va `python -m http.server` bilan oching.
3. Buyruqlarni JS bilan yuboring: `inp.value = '/open 1'; form.requestSubmit()`. So'ng `.msg .mh`, `.rp` va `#out` matnlarini tekshiring.
4. Kengliklar: 360–375px va 1024px. Shart: `document.documentElement.scrollWidth === innerWidth`.

Mock tarmoq uzilishini to'liq taqlid qilmaydi. Reconnect o'zgarishlarini haqiqiy qurilmada internetni o'chirib-yoqib sinang.

## Keyingi rejalar

- `-` prefiksi qo'shildi (`/` ham ishlaydi). Tugmalar (`#chips`) hali `/` bilan.
- Rasm yoki video belgisini bosganda Telegram'ni aynan o'sha xabarda ochish.
