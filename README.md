# terminalgram

Terminal-style Telegram client for Android and desktop (Windows; Linux experimental). Chats and messages as plain text, driven by commands. No pictures, no animations, no noise.

> Unofficial. Not affiliated with or endorsed by Telegram. You use your own Telegram API credentials.

```
> /chats
 1 Ali                  +2  14:52
 2 Dilnoza                  14:31
 3 work-team           +14  14:12
> /open 1
14:49 ali #3
zo'r. hisobotni ham olib kel
> /reply 3 xo'p, olib kelaman
```

## Imkoniyatlar

- Telefon raqam, kod va 2FA parol bilan kirish
- Chatlar ro'yxati, o'qilmaganlar, chatni ochish
- Xabar yuborish, xabarga javob berish, chat ichida qidirish
- Yangi xabarlar ochiq chatda o'zi chiqadi
- Rasm, video va fayllar ekranda faqat `[rasm 240 KB]`, `[video 3.3 MB]` kabi belgi bo'lib ko'rinadi, `/download N` bilan telefonga yuklab olinadi
- Uzun matn (4096 belgidan ortiq) avtomatik bo'laklarga bo'linib yuboriladi

Keyingi rejada: rasm/video belgisini bosganda Telegram'ni aynan o'sha xabarda ochish.

## Buyruqlar

| Buyruq | Vazifasi |
| --- | --- |
| `/chats` | chatlar ro'yxati |
| `/unread` | faqat o'qilmaganlar |
| `/open N` | N-chatni ochish (`/open ali` ism bo'yicha ham) |
| `/send matn` | yuborish (oddiy matn ham yuboriladi) |
| `/reply [N] matn` | `#N` xabarga javob (N siz — oxirgi kelgan xabarga) |
| `/delete [N...]` | `#N` xabarni o'chirish (N siz — oxirgi xabaringiz) |
| `/download N...` | `#N` rasm/video/faylni yuklab olish (`/download 3 5-7` ham bo'ladi) |
| `/upload [-g] [izoh]` | fayl yuborish: fayllar oynasi ochiladi (`-g`: galereyadan rasm/video) |
| `/search so'z` | ochiq chatda qidirish |
| `/more` | eskiroq xabarlar |
| `/back` | chatdan chiqish |
| `/clear` | ekranni tozalash |
| `/update` | yangi versiyani yuklab, o'rnatish (Android va desktop) |
| `/version` | o'rnatilgan versiya |
| `/logout` | akkauntdan chiqish |
| `/reset` | sessiyani o'chirib, qaytadan kirish |
| `/help` | yordam |

Telefonda `/` ni yozish noqulay bo'lsa, `-` ham ishlaydi: `-open 2`, `-reply 3 xo'p`, `-download 5`. Faqat buyruq nomi bilan boshlangan matn buyruq hisoblanadi, `-5 daraja` oddiy xabar bo'lib ketadi.

Yuklanganlar Android'da **Documents/terminalgram/<chat>/** papkasiga tushadi (Fayllar ilovasida va galereyada ko'rinadi), kompyuterda brauzerning yuklamalar papkasiga. Fayl hech qachon o'zi ochilmaydi. Xabarni bosib, **⬇ yuklash** tugmasi bilan ham yuklash mumkin. Yuklash fonda ketadi, bu orada boshqa buyruqlar ishlaydi; 100 MB dan katta fayl uchun tasdiq so'raladi, telefonda 500 MB gacha.

Ochiq chatdagi xabarlar qisqa `#N` raqam oladi: `#1` — yuklangan eng eski xabar, raqamlar vaqt bo'yicha o'sadi. `/more` eskiroq xabarlarni yuklasa, ekrandagi raqamlar o'z joyida yangilanadi. Javob berilgan xabar ostida asl xabardan parcha ko'rinadi: `↳ #3 Ali: zo'r. hisobotni…`.

Xabarni **bosing** — ostida `↩ javob` / `✕ o'chirish` tugmalari chiqadi. O'chirishda tasdiq so'raladi: `ha` — hamma uchun, `men` — faqat sizda.

## Yangilash

Android ilova ishga tushganda GitHub'dagi oxirgi relizni tekshiradi (kuniga ko'pi bilan 2 marta). Yangi versiya bo'lsa `yangi versiya bor: 1.1.0. O'rnatish: /update` deb yozadi. `/update` APK ni yuklab, hajmi va SHA-256 ni tekshiradi, so'ng Android o'rnatish oynasini ochadi:

- Birinchi marta Android "Ushbu manbadan ruxsat berish" ni so'raydi: yoqing va `/update` ni qayta yozing.
- O'rnatishni har doim siz tasdiqlaysiz; Android faqat xuddi shu kalit bilan imzolangan APK ni qabul qiladi.
- Sessiya va sozlamalar saqlanib qoladi.

`v1.0.0` da bu imkoniyat yo'q: undan keyingi versiyani bir marta qo'lda o'rnating, keyin ilova o'zi taklif qiladi.

## O'rnatish (foydalanuvchilar uchun)

1. [Releases](https://github.com/FirdavsAX/terminalgram/releases/latest) sahifasidan `terminalgram-X.Y.Z.apk` ni yuklab oling.
2. Telefonda o'rnating (kerak bo'lsa "noma'lum manbalardan o'rnatish" ga ruxsat bering).
3. Telefon raqamingizni va Telegram yuborgan kodni kiriting. 2FA yoqilgan bo'lsa, parolni ham.

Hech qanday `api_id`/`api_hash` kerak emas. Sessiya faqat telefoningizda saqlanadi va zaxira nusxaga tushmaydi. Telegram'da **Sozlamalar → Qurilmalar** bo'limida `terminalgram` ko'rinadi; istalgan payt u yerdan chiqarib yuborishingiz mumkin.

## Desktop (Windows, Linux)

Xuddi shu `www/` ilovasi [Electron](https://www.electronjs.org) oynasida ishlaydi. Desktop qismi `desktop/` papkasida, umumiy kod (`src/`, `build.mjs`) bitta.

### O'rnatish

[Releases](https://github.com/FirdavsAX/terminalgram/releases/latest) sahifasidan:

| Fayl | Nima |
| --- | --- |
| `terminalgram-X.Y.Z-setup.exe` | Windows installer (administrator huquqi shart emas) |
| `terminalgram-X.Y.Z-portable.exe` | Windows, o'rnatmasdan ishga tushadi |
| `terminalgram-X.Y.Z-linux-x86_64.AppImage` | Linux (tajribaviy) |

Fayllar imzolanmagan:

- **Windows**: "Windows protected your PC" oynasi chiqadi → **More info → Run anyway**.
- **Linux**: `chmod +x terminalgram-*.AppImage && ./terminalgram-*.AppImage`.

Klaviatura: kursor doim kirish maydonida, **Enter** yuboradi, **↑/↓** oldingi buyruqlar (faqat xotirada, diskka yozilmaydi; telefon, kod va parol javoblari tarixga tushmaydi).

Sichqoncha: xabarni bosing → **↩ javob** / **✕ o'chirish**. Keng oynada xabarlar ~80 belgidan uzun qatorga cho'zilmaydi.

Noutbuk uyqudan uyg'onganda yoki ekran qulfdan ochilganda ilova yangi ulanish ochadi va oradagi xabarlarni olib keladi (internet uzilib-qaytgandagidek).

Ekran rasmi, ekran yozuvi va ekran ulashishda terminalgram oynasi qora yoki bo'sh chiqadi (Android'dagi kabi chatlar himoyasi; Windows'da ishlaydi, Linux'da ta'siri yo'q). Shu sababli oynaning skrinshotini olib bo'lmaydi.

Sessiya operatsion tizim kalitlar ombori bilan shifrlanadi (Windows DPAPI, Linux libsecret/kwallet) va `secure-store.json` faylida turadi:

- Windows: `%APPDATA%\terminalgram\`
- Linux: `~/.config/terminalgram/`

Linux'da kalitlar ombori bo'lmasa sessiya saqlanmaydi va har safar qaytadan kirasiz (ilova buni ogohlantiradi). Ilova faqat bitta nusxada ochiladi.

### Yangilash: `/update`

Qayta o'rnatish shart emas. Ilova ochilganda eng so'nggi GitHub Release'ni tekshiradi va yangi versiya bo'lsa `yangi versiya bor … O'rnatish: /update` deb yozadi. `/update` → `ha` deganda yangi installer yuklab olinadi (`latest.yml` dagi sha512 bilan tekshiriladi), ilova yopiladi, yangi versiya o'sha papkaga jim o'rnatiladi va o'zi qayta ochiladi. Sessiya va kalitlar saqlanib qoladi. `/update` kirish (api_id, telefon, kod) so'ralayotganda ham ishlaydi.

- **Installer** (`-setup.exe`) va **Linux AppImage**: o'zi yangilanadi.
- **Portable** `.exe` o'zini almashtira olmaydi: `/update` yangi versiya borligini aytadi va Releases sahifasini ochishni taklif qiladi.
- Yangilanish faqat GitHub Release orqali keladi: `v*` teg → Actions fayllarni (`latest.yml` bilan) release'ga qo'shadi. Release chiqqandan keyin desktop fayllari ~10–15 daqiqada qo'shiladi; undan oldin `/update` "fayllar hali yuklanmagan" deydi.

### Kompyuterda ishga tushirish

Kerak: Node.js 24+.

```bash
npm ci
npm run build          # www/app.js (TG_API_ID/TG_API_HASH berilmasa ilova api_id so'raydi)
cd desktop
npm ci
npm start              # Electron oynasi
```

Installer yig'ish (shu OS uchun): `cd desktop && npm run dist`. Natija `desktop/dist/` da. Windows'da repo qisqa yo'lda bo'lsin (masalan `C:\src\terminalgram`): NSIS 260 belgidan uzun yo'llarni ocholmaydi.

CI: `.github/workflows/desktop.yml` `v*` teg va qo'lda **Run workflow** da Windows va Linux uchun yig'adi va **Artifacts** ga qo'yadi. Tegda fayllarni o'sha tegdagi Release'ga qo'shadi. Release'ni `apk.yml` yaratadi, desktop workflow uni 30 daqiqagacha kutadi va o'zi yaratmaydi, shuning uchun ikkala workflow to'qnashmaydi.

## Windows terminali: `davs`

cmd/PowerShell uchun alohida buyruq (`cli/` papkasi). Brauzer yoki Electron kerak emas.

**Tayyor fayl (Node.js ham, api_id ham kerak emas):** [Releases](https://github.com/FirdavsAX/terminalgram/releases/latest) dan `davs.exe` ni yuklab oling (`davs.exe.sha256` bilan tekshirish mumkin), PATH'dagi papkaga qo'ying (masalan `C:\Tools`). Telegram kaliti reliz yig'ilganda GitHub Secrets'dan joylanadi (APK va desktop bilan bir xil), faqat telefon va kod so'raladi. Fayl imzolanmagan, Windows SmartScreen ogohlantirishi mumkin.

**Manba koddan** (Node.js 22+; kalit repoda yo'q, shuning uchun birinchi ishga tushirishda `api_id`/`api_hash` yoki `TG_API_ID`/`TG_API_HASH` env so'raladi):

```powershell
cd cli
npm install
npm link             # davs buyrug'i PATH'ga tushadi
```

Telefon va kod so'raladi. Saqlanadigan ma'lumotlar Windows DPAPI bilan shifrlanadi.

| Buyruq | Vazifasi |
| --- | --- |
| `davs` | interaktiv rejim (oddiy matn ochiq chatga yuboriladi) |
| `davs -chats` | chatlar ro'yxati |
| `davs -unread` | o'qilmagan xabarlarni ko'rsatadi va o'qilgan deb belgilaydi (`-chats` shart emas); `-unread N` = `-open N` |
| `davs -open 1` | 1-chatni ochish (`davs -open ali` ism bo'yicha ham) |
| `davs -send 4 Salom` | 4-chatga yuborish (`-send matn` ochiq chatga) |
| `davs -reply 3 xo'p` | `#3` xabarga javob |
| `davs -upload fayl` | faylni ochiq chatga yuborish; `-upload 2 "D:\a b.pdf" izoh` (N-chatga, izoh bilan), `-g` rasm/video sifatida |
| `davs -download 3` | `#3` rasm/video/faylni yuklab olish; `3 5-7`, `--dir D:\papka` ham mumkin; 300 MB dan kattasi uchun `-y` |
| `davs -delete 3`, `-search so'z`, `-more`, `-back`, `-logout`, `-reset`, `-help` | web ilovadagi kabi |

Prefiks `-` (cmd'da `/` noqulay), `/` ham ishlaydi. Yuklanganlar `%USERPROFILE%\Downloads\terminalgram\<chat>` ga tushadi. `&`, `|`, `<`, `>` bor matnni qo'shtirnoqqa oling: `davs -send 4 "a & b"`, yoki stdin orqali: `echo a & b | davs -send 4`. Interaktiv rejimda Tab buyruq nomini to'ldiradi. Bir vaqtda faqat bitta `davs` ishlaydi.

## Reliz chiqarish (loyiha egasi uchun)

### 1. Bir martalik sozlash: GitHub Secrets

**Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Qiymati |
| --- | --- |
| `TG_API_ID` | [my.telegram.org](https://my.telegram.org) → API development tools dagi `api_id` |
| `TG_API_HASH` | o'sha yerdagi `api_hash` |
| `ANDROID_KEYSTORE_BASE64` | keystore faylining base64 ko'rinishi (pastga qarang) |
| `ANDROID_KEYSTORE_PASSWORD` | keystore paroli |
| `ANDROID_KEY_ALIAS` | `terminalgram` |
| `ANDROID_KEY_PASSWORD` | kalit paroli (odatda keystore paroli bilan bir xil) |

> `api_id`/`api_hash` ni **hech qachon** kodga yoki commitga yozmang: Telegram ochiq joyga chiqqan kalitni bloklaydi (`API_ID_PUBLISHED_FLOOD`) va ilova hamma uchun ishlamay qoladi.

Keystore yaratish — Java o'rnatmasdan, brauzerda (GitHub Codespaces, bepul):

1. Repo sahifasida **Code → Codespaces → Create codespace on main**. Brauzerda VS Code ochiladi.
2. Pastdagi **Terminal** ga kiriting (fayllar repodan tashqarida, `~` da yaratiladi):
   ```bash
   cd ~
   java -version || (sudo apt-get update && sudo apt-get install -y openjdk-21-jdk-headless)
   keytool -genkeypair -keystore terminalgram.jks -storetype PKCS12 -alias terminalgram -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=terminalgram"
   ```
   Parol ikki marta so'raladi (kamida 6 belgi). Bu `ANDROID_KEYSTORE_PASSWORD` va `ANDROID_KEY_PASSWORD` (ikkalasi bir xil).
3. Base64 ga o'tkazib, ochish:
   ```bash
   base64 -w0 terminalgram.jks > keystore.b64 && code keystore.b64
   ```
   Ochilgan matnni to'liq nusxalang (Ctrl+A, Ctrl+C) va `ANDROID_KEYSTORE_BASE64` secretiga qo'ying. Shu matn va parolni parol menejeringizda ham saqlang: bu keystore'ning zaxira nusxasi. Yo'qolsa, yangi versiyalar eski ilova ustiga o'rnatilmaydi.
4. Tozalash: `rm ~/terminalgram.jks ~/keystore.b64`, so'ng **github.com/codespaces** da codespace'ni o'chiring (⋯ → Delete).

Kompyuterda JDK bo'lsa, xuddi shu `keytool` buyrug'ini lokal ishlatish ham mumkin.

### 2. Reliz

`package.json` dagi `version` ni oshiring. So'ng brauzerda: **Releases → Draft a new release → Choose a tag** ga `v1.0.0` yozib **Create new tag**, keyin **Publish release**. Yoki terminaldan:

```bash
git tag v1.0.0
git push origin v1.0.0
```

GitHub Actions bir necha daqiqada imzolangan APK ni, so'ng desktop fayllarini (`.exe`, `.AppImage`, `/update` uchun `latest*.yml` va `.blockmap`) yig'ib, o'sha release sahifasiga qo'shadi. O'rnatilgan desktop ilovalar uni `/update` bilan oladi. `main` ga har bir push esa sinov uchun APK ni **Actions → Build APK → Artifacts** ga qo'yadi.

### Kompyuterda yig'ish

Kerak: Node.js 24+, JDK 21, Android SDK. `TG_API_ID`/`TG_API_HASH` muhit o'zgaruvchilari berilmasa, ilova foydalanuvchidan o'z `api_id`/`api_hash` sini so'raydi.

```bash
npm ci
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
# android/app/build/outputs/apk/debug/app-debug.apk
```

Ilova faqat Android APK sifatida ishlaydi: `www/` dagi interfeys Capacitor orqali APK ichiga joylanadi va telefonda lokal ochiladi, hech qanday web server yoki sayt yo'q.

## Tuzilishi

```
src/app.js      login va buyruqlar
src/term.js     terminal interfeysi (chiqish, prompt, kiritish)
src/format.js   vaqt, ism va xabar formatlash
src/storage.js  kalitlar va sessiyani saqlash
src/shim.js     brauzer uchun Buffer/process
www/index.html  interfeys
build.mjs       esbuild sozlamasi
android/        Capacitor Android loyihasi
desktop/        Electron: main.js (oyna, shifrlangan saqlash), preload.js, electron-builder sozlamasi
```

## Xavfsizlik

- Reliz APK dagi ilova kaliti (`api_id`/`api_hash`) build paytida GitHub Secrets dan qo'shiladi va repoda saqlanmaydi. Kalit hech kimning akkauntiga kirish bermaydi: har bir foydalanuvchi sessiyasi faqat o'z telefonida.
- Kalitsiz yig'ilgan versiyada foydalanuvchi kiritgan `api_id`/`api_hash` faqat muvaffaqiyatli logindan keyin saqlanadi.
- Release APK keystore bilan imzolanadi; keystore va parollar ham faqat GitHub Secrets da.
- Desktop'da sessiya OS kalitlar ombori bilan shifrlanadi (Electron `safeStorage`). Sahifada Node.js yo'q (`contextIsolation`, `sandbox`), boshqa saytga o'tish va yangi oyna ochish bloklangan.
- Desktop `/update` faqat shu repo'ning GitHub Release'idan HTTPS orqali yuklaydi va faylni `latest.yml` dagi sha512 bilan tekshiradi. Installer imzolanmagan, shuning uchun yangilanishga ishonch GitHub repo va reliz huquqlariga bog'liq: reliz qila oladigan har kim yangilanish chiqara oladi.
- Android zaxira nusxasi (`allowBackup`, cloud backup, device transfer) o'chirilgan: sessiya boshqa qurilmaga ko'chmaydi.
- `index.html` da qat'iy Content-Security-Policy: skriptlar faqat ilovaning o'zidan, tarmoq faqat `wss://*.web.telegram.org` ga.
- Barcha matn `textContent` orqali chiqariladi (HTML injection yo'q).

- Telegram akkaunti uchun xavfli ma'lumotlar (`api_hash`, sessiya) repoga tushmasligi kerak. Ularni kodga yozmang.
- Telegram API qoidalariga rioya qiling: ommaviy xabar tarqatish yoki avtomatik spam akkauntni cheklatishi mumkin.

## Muammolar

**`uq.default.type is not a function`** (api_hash kiritilgandan keyin): `build.mjs` `os` modulini bo'sh obyekt bilan almashtirgan edi, GramJS esa `os.type()` ni chaqiradi. Endi `os` → `os-browserify/browser`. Agar eski versiyada kalitlar saqlanib qolgan bo'lsa, yangi APK da `/reset` qiling.

## Litsenziya

[Apache License 2.0](LICENSE).

Foydalanilgan kutubxonalar: [GramJS](https://github.com/gram-js/gramjs) (MIT), [Capacitor](https://capacitorjs.com) (MIT), [Electron](https://www.electronjs.org) (MIT).
