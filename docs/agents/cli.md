# Windows terminali (`cli/`, `davs` buyrug'i)

Alohida Node paketi (`cli/package.json`, ESM, Node 22+). Web ilovadan farqi: brauzer ham, Electron ham yo'q, GramJS to'g'ridan-to'g'ri TCP orqali ishlaydi. `src/` dagi kod ishlatilmaydi (`cli/src/format.js` — `src/format.js` ning nusxasi, ikkalasini birga yangilang).

## Fayllar

`bin/davs.js` bor-yo'g'i `src/cli.js` ni chaqiradi. Barcha mantiq `cli/src/` da, mas'uliyat bo'yicha papkalarga bo'lingan:

```
cli/
  bin/davs.js            kirish nuqtasi (3 qator)
  build.mjs              esbuild + Node SEA (davs.exe), kirish: bin/davs.js
  test/                  soxta Telegram bilan end-to-end sinov
  src/
    cli.js               argv: argumentsiz -> repl.js, argumentli -> bitta buyruq; signal/rejection
    repl.js              interaktiv rejim: readline, Tab, qatorlar navbati
    errors.js            explain(e): xatoni tushuntirish, buzuq kalit/sessiyani tozalash
    config.js            VERSION, o'rnatilgan kalit, PAGE, UNREAD_*, NET_TIMEOUT, MAX_MSG, BIG_FILE
    format.js            sof formatlash, clean(), safeFileName (src/format.js nusxasi)
    ui.js                rang, print (prompt'ni qayta chizadi), ask, progress
    store.js             state/* ga yupqa fasad
    client/
      gram.js            GramJS ni kerak bo'lganda yuklash (+ test uchun soxta mijoz)
      connect.js         connect(): kalit (env > saqlangan > o'rnatilgan > so'rash), login, shutdown()
      net.js             net(): 20 s kutish chegarasi
    state/
      session.js         `st` (jarayon holati) YAGONA egasi + persist()
      statefile.js       state.json (chat nomlari, id'lar; matn yo'q)
      secrets.js         secure.bin (api_id/api_hash/sessiya), dpapi.js — Windows DPAPI
      lock.js            davs.lock (bitta sessiya - bitta jarayon)
      paths.js           DIR va fayl yo'llari (DAVS_HOME)
    chats/
      dialogs.js         chatlar ro'yxati, unreadSlice(), raqamlash
      select.js          useChat/selectChat/resolveChat/entityOf/needChat
    messages/
      numbering.js       #N raqamlar: numOf, idOf, track
      render.js          render, showMsgs (id'lar await'dan OLDIN band qilinadi), "── N ta yangi ──"
      readstate.js       markReadUpTo, fetchAfter/fetchRecent/fetchUnread
      open.js            showChat/openByArg: -open va -unread N umumiy oqimi
      live.js            REPL'da kelayotgan xabarlar
      send.js            chunks, stdin, send, primeChat
      upload.js          -upload
      download.js        -download
    commands/
      index.js           COMMANDS ro'yxati, parseCommand, runCommand, runText
      <nom>.js           har buyruq alohida fayl (account.js: back/clear/version/logout/reset/exit)
```

Bog'liqlik yo'nalishi (teskarisi taqiqlangan, sikl yo'q):

```
bin -> cli -> repl -> commands -> messages -> chats -> client -> state -> (fayllar)
                                      ui / format / config: hamma ishlatadi
```

| Nimani o'zgartirmoqchisiz | Qayerda |
| --- | --- |
| Yangi buyruq | `commands/<nom>.js` + `commands/index.js` ro'yxati |
| O'qilgan/o'qilmagan mantig'i | `messages/readstate.js`, `messages/open.js`, `commands/unread.js` |
| Xabar chiqarish ko'rinishi | `messages/render.js` |
| Kelayotgan xabarlar (REPL) | `messages/live.js` |
| Chat ro'yxati, raqamlash | `chats/dialogs.js`, `chats/select.js` |
| Nimani diskka saqlash | `state/session.js` (`persist`), `state/statefile.js` |
| Login, kalitlar | `client/connect.js`, `state/secrets.js` |
| Chegaralar (sahifa, kutish) | `config.js` |

## O'qilgan / o'qilmagan

- **Qoida:** chat faqat **ekranga chiqarilgan eng yangi xabargacha** o'qilgan deb belgilanadi (`markReadUpTo(entity, maxId)`), hech qachon "hammasi" emas. So'rov `await` qilinadi, aks holda bir martalik `davs` chiqib ketib, belgi yo'qolishi mumkin.
- `-unread` (argumentsiz, `-chats` shart emas): ro'yxatni yangilaydi, o'qilmagan chatlarning (≤10) o'qilmagan xabarlarini (har biri ≤30, eskisidan boshlab) chiqaradi va o'qilgan deb belgilaydi. Bitta chat bo'lsa u ochiq qoladi (`#N` ishlaydi). Chiqmay qolganlari haqida "yana … bor" deyiladi va ular o'qilmagan bo'lib qoladi.
- `-unread N|ism` = `-open N|ism`. `-open` o'qilmagani `PAGE` dan ko'p bo'lsa, o'qilmaganlarning hammasini (≤100) oladi; birinchi yangi xabar oldidan `── N ta yangi ──` chiqadi (`dialog.readInboxMaxId` bo'yicha).
- `-open` (argumentsiz) ochiq chatni **yangilaydi**: raqamlar saqlanadi, faqat yangi xabarlar chiqadi ("yangi xabar yo'q").
- REPL: ochiq chatdagi xabar chiqadi va shu xabargacha o'qilgan bo'ladi; boshqa chatdan kelsa faqat `● Ali: yangi xabar (+3)` qatori va hisoblagich oshadi (matn ko'rsatilmaydi, shuning uchun o'qilgan deb belgilanmaydi).
- Testda: `DAVS_MOCK=bulk` (45 o'qilmagan), `DAVS_MOCK_STATEFUL=1` (`read.log` dagi belgi serverdek hisobga olinadi).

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

## `-upload`

`-upload [N] [-g] fayl [izoh]` (`commands/upload.js` + `messages/upload.js`). Yo'lda bo'sh joy bo'lsa `"qo'shtirnoq"` ichida. `N` bo'lsa shu chat tanlanadi. Fayl diskdan oqim bilan yuboriladi (GramJS yo'lni o'zi o'qiydi), `net()` 20 s chegarasisiz; `MAX_UPLOAD` = 2000 MB. Standart: hujjat sifatida; `-g` va kengaytma rasm/video bo'lsa media sifatida. Xatoda `exitCode = 1`.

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
- `client/gram.js` GramJS'ni `await import()` bilan yuklaydi (bundler ko'rishi uchun); `bufferutil`/`utf-8-validate` o'rniga ularning JS `fallback.js` fayllari (native `.node` exe'ga kirmaydi). Testda soxta mijoz `globalThis.__DAVS_TEST_GRAM__` orqali beriladi.
- Lokal: `cd cli && npm run build:exe` -> `cli/dist/davs.exe`. Haqiqiy login qo'lda sinalishi kerak.

## O'rnatish

```powershell
cd cli
npm install
npm link        # yoki: npm i -g .   -> davs buyrug'i PATH'ga tushadi
```

Qo'lda sinash (Telegram akkauntisiz): `npm test`. Haqiqiy login va tarmoq uzilishi qo'lda sinalishi kerak.
