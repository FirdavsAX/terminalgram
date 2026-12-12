# Windows terminali (`cli/`, `davs` buyrug'i)

Alohida Node paketi (`cli/package.json`, ESM, Node 22+). Web ilovadan farqi: brauzer ham, Electron ham yo'q, GramJS to'g'ridan-to'g'ri TCP orqali ishlaydi. `src/` dagi kod ishlatilmaydi (`cli/src/format.js` — `src/format.js` ning nusxasi, ikkalasini birga yangilang).

## Fayllar

| Fayl | Vazifasi |
| --- | --- |
| `cli/bin/davs.js` | kirish nuqtasi: argumentsiz — interaktiv (REPL), argumentli — bitta buyruq va chiqish |
| `cli/src/core.js` | `COMMANDS`, GramJS mijozi, `#N` raqamlar, `download` |
| `cli/src/store.js` | DPAPI bilan shifrlangan `secure.bin`, `state.json`, `davs.lock` |
| `cli/src/ui.js` | rang, chiqarish, savol (parol yashirin), yuklash progressi |
| `cli/src/format.js` | sof formatlash + `safeFileName` |
| `cli/test/` | soxta (mock) Telegram bilan end-to-end sinov: `cd cli && npm test` |

## Qoidalar

- Buyruq prefiksi `-` (cmd'da `/` noqulay), `/` ham ishlaydi. Birinchi argument ma'lum buyruq nomi bo'lsa, prefiks shart emas.
- **Har bir `davs` chaqiruvi alohida jarayon**, shuning uchun holat `state.json` da saqlanadi: oxirgi `/chats` ro'yxati (`-open N` shu raqamlarni ishlatadi) va ochiq chatning `#N` raqamlari. Yangi buyruq qo'shsangiz, holat o'zgarsa `persist()` ni chaqiring.
- `-send N matn`: birinchi so'z butun son va undan keyin matn bo'lsa, N-chat. Aks holda ochiq chatga. Chat tanlanganda oxirgi 20 xabar jim yuklanadi, shunda `#N` raqamlar ekrandagiga mos bo'ladi.
- **Bitta sessiya — bitta jarayon**: `davs.lock` (PID) ikkinchi `davs` ni rad etadi, aks holda Telegram `AUTH_KEY_DUPLICATED` bilan sessiyani o'chiradi. Lokal buyruqlar (`-help`, `-version`, `-clear`, `-back`) qulfsiz va tarmoqsiz ishlaydi.
- Secret'lar: `api_id`/`api_hash` yoki `TG_API_ID`/`TG_API_HASH` env (env'dan kelganlar saqlanmaydi); sessiya faqat muvaffaqiyatli logindan keyin. Windows'da DPAPI (PowerShell stdin orqali, buyruq satrida emas). Boshqa OS'da faqat 0600 fayl (shifrsiz).
- Telegramdan kelgan matn terminalga `clean()`/`cleanBody()` orqali chiqadi: ESC va C1 boshqaruv belgilari olib tashlanadi (terminal buyruqlarini yashirincha yuborish mumkin bo'lmasin).

- `-open N | ism | (bo'sh)`: raqam, chat nomining bir qismi yoki ochiq chatni yangilash. Bir nechta mos kelsa, ro'yxat chiqadi.
- `-send -- matn`: matn raqam bilan boshlansa ham ochiq chatga yuboradi. Matn bo'sh bo'lsa va stdin quvur bo'lsa, matn stdin'dan olinadi (`echo a & b | davs -send 4`: `& | < > %` uchun qo'shtirnoq kerak emas). 4096 belgidan uzun matn bo'laklarga bo'linadi.
- Bir martalik `-send` kimga ketganini `→ Ali` qatori bilan ko'rsatadi (raqam eskirgan ro'yxatdan bo'lishi mumkin).
- `state.json` da faqat chat nomlari va xabar id'lari bor, **xabar matni yozilmaydi** (iqtiboslar xotirada, kerak bo'lsa serverdan olinadi). Buzilgan `state.json` e'tiborsiz qoldiriladi.
- `davs.lock`: yangi yaratilgan bo'sh qulf poyga holatida o'chirib yuborilmaydi. Tab — buyruq nomini to'ldiradi (REPL).

## `-download`

`-download N [N...] [N-M] [--dir papka]`. `N` — ochiq chatdagi `#N`. Standart papka `%USERPROFILE%\Downloads\terminalgram\<chat>`.

- Fayl nomini jo'natuvchi tanlaydi, shuning uchun `safeFileName()` papka, `..`, `: * ? " < > |`, `CON/NUL…`, oxiridagi nuqta/bo'shliqlarni tozalaydi; mavjud fayl ustiga yozilmaydi (`nom (1).ext`).
- Avval `nom.part` ga yoziladi, tugagach nomi o'zgaradi; xatoda `.part` o'chiriladi.
- Yuklash `net()` 20 s chegarasidan tashqarida (katta fayllar); faqat `photo`/`document` yuklanadi.
- 300 MB dan katta fayl so'raydi (`ha`), quvurda yoki `-y` bo'lmasa o'tkazib yuboriladi: `-download N -y`.
- Fayl hech qachon avtomatik ochilmaydi.

## Reliz (`davs.exe`)

`.github/workflows/cli.yml` (tag `v*` yoki qo'lda): `npm test`, keyin `cli/build.mjs` esbuild bilan butun kodni (GramJS bilan) `dist/davs.cjs` ga yig'adi va `TG_API_ID`/`TG_API_HASH` secret'larini `define` orqali joylaydi; so'ng Node SEA + postject bilan `davs.exe`. Natija GitHub Release'ga (apk.yml yaratgan) yuklanadi.

- Secret faqat bundle qadamida; postject qadami (`--exe-only`) secretsiz. Kalitni hech qachon repoga yozmang. Exe'dan uni chiqarib olish mumkin, xuddi APK'dagidek.
- Kalit tartibi: env > saqlangan > o'rnatilgan (exe) > so'rash. O'rnatilgan kalit `secure.bin` ga yozilmaydi.
- `core.js` GramJS'ni `await import()` bilan yuklaydi (bundler ko'rishi uchun); `bufferutil`/`utf-8-validate` o'rniga ularning JS `fallback.js` fayllari (native `.node` exe'ga kirmaydi). Testda soxta mijoz `globalThis.__DAVS_TEST_GRAM__` orqali beriladi.
- Lokal: `cd cli && npm run build:exe` -> `cli/dist/davs.exe`. Haqiqiy login qo'lda sinalishi kerak.

## O'rnatish

```powershell
cd cli
npm install
npm link        # yoki: npm i -g .   -> davs buyrug'i PATH'ga tushadi
```

Qo'lda sinash (Telegram akkauntisiz): `npm test`. Haqiqiy login va tarmoq uzilishi qo'lda sinalishi kerak.
