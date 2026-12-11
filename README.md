# terminalgram

Terminal-style Telegram client for Android. Chats and messages as plain text, driven by commands. No pictures, no animations, no noise.

> Unofficial. Not affiliated with or endorsed by Telegram. You use your own Telegram API credentials.

```
> /chats
 1 Ali                  +2  14:52
 2 Dilnoza                  14:31
 3 work-team           +14  14:12
> /open 1
14:49 ali #9041
zo'r. hisobotni ham olib kel
> /reply 9041 xo'p, olib kelaman
```

## Imkoniyatlar

- Telefon raqam, kod va 2FA parol bilan kirish
- Chatlar ro'yxati, o'qilmaganlar, chatni ochish
- Xabar yuborish, xabarga javob berish, chat ichida qidirish
- Yangi xabarlar ochiq chatda o'zi chiqadi
- Rasm, video va fayllar faqat `[rasm]`, `[video]`, `[fayl]` belgisi sifatida ko'rinadi

Keyingi rejada: rasm/video belgisini bosganda Telegram'ni aynan o'sha xabarda ochish.

## Buyruqlar

| Buyruq | Vazifasi |
| --- | --- |
| `/chats` | chatlar ro'yxati |
| `/unread` | faqat o'qilmaganlar |
| `/open N` | N-chatni ochish |
| `/send matn` | yuborish (oddiy matn ham yuboriladi) |
| `/reply ID matn` | `#ID` xabarga javob |
| `/delete [ID...]` | xabarni o'chirish (ID siz — oxirgi xabaringiz) |
| `/search so'z` | ochiq chatda qidirish |
| `/more` | eskiroq xabarlar |
| `/back` | chatdan chiqish |
| `/clear` | ekranni tozalash |
| `/logout` | akkauntdan chiqish |
| `/reset` | `api_id`, `api_hash` va sessiyani o'chirish |
| `/help` | yordam |

Xabarni **bosing** — ostida `↩ javob` / `✕ o'chirish` tugmalari chiqadi. O'chirishda tasdiq so'raladi: `ha` — hamma uchun, `men` — faqat sizda.

## Boshlash

1. [my.telegram.org](https://my.telegram.org) da **API development tools** bo'limidan `api_id` va `api_hash` oling.
2. APK ni o'rnating (pastga qarang).
3. Birinchi ishga tushishda `api_id`, `api_hash`, so'ng telefon raqam va Telegram kodini kiriting.

`api_id`, `api_hash` va sessiya faqat telefon xotirasida saqlanadi. Sessiya akkauntingizga to'liq kirish beradi: uni hech kimga bermang.

## APK yig'ish

### GitHub Actions orqali

**Actions** > **Build APK** > **Run workflow**. Tugagach `terminalgram-apk` artifactidan `app-debug.apk` ni yuklab oling.

### Kompyuterda

Kerak: Node.js 22+, JDK 21, Android SDK.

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
```

## Xavfsizlik

- `api_id`/`api_hash` faqat muvaffaqiyatli logindan keyin saqlanadi; noto'g'ri kalitlar qotib qolmaydi, `/reset` bilan tozalanadi.
- Android zaxira nusxasi (`allowBackup`, cloud backup, device transfer) o'chirilgan: sessiya boshqa qurilmaga ko'chmaydi.
- `index.html` da qat'iy Content-Security-Policy: skriptlar faqat ilovaning o'zidan, tarmoq faqat `wss://*.web.telegram.org` ga.
- Barcha matn `textContent` orqali chiqariladi (HTML injection yo'q).

- Telegram akkaunti uchun xavfli ma'lumotlar (`api_hash`, sessiya) repoga tushmasligi kerak. Ularni kodga yozmang.
- Telegram API qoidalariga rioya qiling: ommaviy xabar tarqatish yoki avtomatik spam akkauntni cheklatishi mumkin.

## Muammolar

**`uq.default.type is not a function`** (api_hash kiritilgandan keyin): `build.mjs` `os` modulini bo'sh obyekt bilan almashtirgan edi, GramJS esa `os.type()` ni chaqiradi. Endi `os` → `os-browserify/browser`. Agar eski versiyada kalitlar saqlanib qolgan bo'lsa, yangi APK da `/reset` qiling.

## Litsenziya

[Apache License 2.0](LICENSE).

Foydalanilgan kutubxonalar: [GramJS](https://github.com/gram-js/gramjs) (MIT), [Capacitor](https://capacitorjs.com) (MIT).
