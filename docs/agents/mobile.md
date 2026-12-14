# Mobil ilova (Android, Capacitor 9)

APK — Capacitor WebView ichida ochiladigan `www/` ilova (qarang [web.md](web.md)). Web server yoki sayt yo'q: fayllar APK ichida, tarmoq faqat Telegram'ga (`wss://*.web.telegram.org`).

## Versiyalar

| Narsa | Qiymat | Qayerda |
| --- | --- | --- |
| Capacitor | 9.1.x (`@capacitor/android`, `core`, `cli`) | `package.json` |
| appId | `dev.firdavsax.terminalgram` | `capacitor.config.json`, `android/app/build.gradle` |
| minSdk / compileSdk / targetSdk | 26 / 37 / 37 | `android/variables.gradle` |
| Android Gradle Plugin | 9.4.1 | `android/build.gradle` |
| Gradle | 9.8.2 | `android/gradle/wrapper/gradle-wrapper.properties` |
| JDK | 21 (CI: Temurin) | `.github/workflows/apk.yml` |
| Node.js | 24+ | `package.json` → `engines` |

`android/` Capacitor 9 shabloniga mos (PR #4). Capacitor'ni yangilaganda shablon fayllarini (`variables.gradle`, `build.gradle`, wrapper) yangi shablon bilan solishtiring. Aks holda CI yiqiladi.

## Muhim fayllar

| Fayl | Izoh |
| --- | --- |
| `capacitor.config.json` | `webDir: "www"`, `backgroundColor`, `allowMixedContent: false` |
| `android/app/build.gradle` | imzolash va versiya **env'dan**; repoda secret yo'q |
| `android/app/src/main/AndroidManifest.xml` | `allowBackup="false"`, `fullBackupContent="false"`, `dataExtractionRules`, `INTERNET`; `/download` uchun `READ/WRITE_EXTERNAL_STORAGE` faqat `maxSdkVersion="29"` gacha va `requestLegacyExternalStorage` (Android 10) |
| `@capacitor/filesystem` | `/download` fayllarni `Directory.Documents` ga yozadi. Android 11+ da ruxsat so'ralmaydi, 8–10 da birinchi yuklashda so'raladi. Plagin `npx cap sync` da (CI) ro'yxatga olinadi |
| `res/xml/data_extraction_rules.xml` | cloud backup va device transfer'dan hamma narsa chiqarilgan: sessiya boshqa qurilmaga ko'chmaydi |
| `MainActivity.java` | `BridgeActivity`, faqat `UpdaterPlugin` ni ro'yxatga oladi |
| `UpdaterPlugin.java` | `/update`: `getInfo` (versionName/Code), `latest` (`releases/latest/download/latest-android.json`, ≤ 16 KB), `download` (`size` ni `call.getData().optLong` bilan o'qing: `getLong` Integer sonda 0 qaytaradi; faqat `github.com/FirdavsAX/terminalgram/releases/download/...apk`, redirect faqat GitHub hostlariga, hajm ≤ 200 MB va **SHA-256** `latest-android.json` dagiga teng bo'lishi shart), `install` (FileProvider + `ACTION_VIEW`; ruxsat bo'lmasa "noma'lum manbalar" sozlamasi) |
| `res/xml/file_paths.xml` | FileProvider faqat `cache/updates/` ni ulashadi (yangilanish APK) |

### O'zgartirmang (yoki juda ehtiyot bo'ling)

- `build.gradle`:
  - `ANDROID_KEYSTORE_FILE`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`;
  - `hasReleaseKey` mantig'i: kalit bo'lmasa imzosiz release;
  - `APP_VERSION_CODE`, `APP_VERSION_NAME`.
- Manifest'dagi backup sozlamalari.
- Keystore yoki parolni hech qachon repoga qo'shmang. `.gitignore` `*.jks`, `*.keystore`, `.env` larni chiqarib tashlaydi.

## Ekran va tizim panellari

- Capacitor 9 `SystemBars` plagini ishlatiladi, standart `insetsHandling: "native"`. CSS rejimida u `--safe-area-inset-*` o'zgaruvchilarini beradi.
- `www/index.html` ikkalasini ham hisobga oladi: `max(16px, env(safe-area-inset-*), var(--safe-area-inset-*, 0px))`. Bu telefon yonboshlab ushlanganda notch va kesimlar uchun kerak.
- `#app` `padding-top: env(safe-area-inset-top)` ga ega.
- Telefonda kirish maydoniga avtomatik fokus berilmaydi (`finePointer` false), aks holda klaviatura o'zi ochilib ketadi.
- Kichik ekranda shrift 12px gacha tushadi. Katta tizim shrifti bilan ham 360px kenglikda yon tomonga toshish bo'lmasligi kerak.

## Yig'ish

**Lokal** (Node 24, JDK 21, Android SDK kerak):

```bash
npm ci
npm run build                 # TG_API_ID/TG_API_HASH env bo'lmasa ilova api_id so'raydi
npx cap sync android
cd android && ./gradlew assembleDebug
# android/app/build/outputs/apk/debug/app-debug.apk
```

Agent muhitida JDK yoki SDK yo'q bo'lsa, APK'ni lokal yig'ishga urinmang: CI'dan foydalaning.

**CI** — `.github/workflows/apk.yml`:

- **Qachon ishga tushadi:** qo'lda (Run workflow, istalgan branch), `main` ga push, `v*` teg va GitHub'da e'lon qilingan release.
- **`concurrency`:** bitta ref uchun faqat bitta ishga tushirish; yangisi kelsa, eskisi bekor qilinadi.
- **`apk` job** (`contents: read`):
  1. `checkout` (`persist-credentials: false`), Node 24, JDK 21.
  2. Versiya: tegda `vX.Y.Z` → `X.Y.Z`; boshqa holatda `package.json versiyasi + -dev.RUN`. `APP_VERSION_CODE = GITHUB_RUN_NUMBER`.
  3. `npm ci --ignore-scripts`: paketlarning o'rnatish skriptlari ishlamaydi.
  4. "Build web" (`TG_API_*` secret'lar shu qadamga beriladi), keyin `npx cap sync android`.
  5. "Keystore": `ANDROID_KEYSTORE_BASE64` `$RUNNER_TEMP/release.jks` ga yoziladi. Bu npm'dan **keyin** bajariladi.
  6. "Gradle": imzo secret'lari faqat shu qadamga beriladi. Kalit bo'lsa `assembleRelease`, bo'lmasa `assembleDebug`.
  7. Natija `terminalgram-<versiya>.apk` artifact sifatida yuklanadi. `if: always()` qadamida keystore o'chiriladi.
- **`release` job** (`needs: apk`, faqat `refs/tags/v*`, `contents: write`):
  1. Imzo va API kaliti borligini tekshiradi; yo'q bo'lsa reliz to'xtatiladi.
  2. Artifact'ni yuklab oladi va `gh release create/upload --clobber` bilan relizga qo'shadi.

**CI'ni o'zgartirganda:**

- Secret'larni job darajasidagi `env` ga ko'chirmang.
- Fayl nomini job `outputs` orqali uzatmang. GitHub secret'ga o'xshagan qiymatni "Skip output … may contain secret" deb tashlab yuboradi. Shuning uchun `release` job faylni `ls terminalgram-*.apk` bilan o'zi topadi.
- Release job hech qanday npm yoki Gradle kodini ishga tushirmasligi kerak.
- `actions/upload-artifact@v4` Node 20 haqida ogohlantirish beradi. Yangilash kutilmoqda, bu xato emas.

## Secret'lar (GitHub → Settings → Secrets → Actions)

`TG_API_ID`, `TG_API_HASH`, `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.

- Secret'lar shu repoga tegishli: boshqa repo ularni ishlata olmaydi.
- Desktop workflow faqat `TG_API_*` dan foydalanadi.
- Keystore yo'qolsa, yangi APK eski o'rnatilgan ilova ustiga o'rnatilmaydi. Keystore yaratish tartibi README'da.

## Reliz

1. `package.json` dagi `version` ni oshiring (PR orqali).
2. Loyiha egasi `vX.Y.Z` teg yoki GitHub Release yaratadi.
3. `apk.yml` imzolangan `terminalgram-X.Y.Z.apk` ni relizga qo'shadi. `desktop.yml` relizni kutadi va desktop fayllarini qo'shadi.

Agent o'zi teg qo'ymaydi va reliz chiqarmaydi, faqat so'ralganda.

### Ilova ichida yangilash bilan bog'liq qoidalar

- Tekshiruv **GitHub API'siz**: `apk.yml` release job har relizga `latest-android.json` (`version`, `apk`, `size`, `sha256`) qo'shadi, ilova uni native `Updater.latest()` bilan `releases/latest/download/` dan o'qiydi. `api.github.com` ishlatmang: tokensiz u bir IP'ga soatiga 60 so'rov beradi, ko'p telefon bitta IP'da bo'ladi ("so'rovlar chegarasi" xatosi shundan edi).
- `src/update.js` JSON'ni tekshiradi: versiya `X.Y.Z`, `apk` aynan `terminalgram-X.Y.Z.apk`, sha256 64 hex. APK nomini va teg formatini (`vX.Y.Z`) o'zgartirmang; release job nom tegga mos kelmasa to'xtaydi.
- `latest-android.json` i yo'q eski relizlar (`v1.0.3` gacha) yangilanish sifatida ko'rilmaydi.
- Faqat `X.Y.Z` solishtiriladi: `1.0.0-dev.N` test build'ga `1.0.0` taklif qilinmaydi (versionCode pastroq bo'lardi). Yangi reliz tegi oldingisidan katta bo'lsin.
- Reliz **imzolangan** bo'lishi shart (release job buni tekshiradi): boshqa kalitli APK ni Android o'rnatmaydi.
- CSP'ga GitHub qo'shilmaydi: barcha yangilanish so'rovlari native qismda.

## Telefonda sinash

- **APK'ni olish:** Actions → Build APK → kerakli branch → Run workflow, so'ng Artifacts'dan `terminalgram-apk` ni yuklab o'rnating. Imzosiz debug APK imzolangan reliz ustiga o'rnatilmaydi: avval eskisini o'chirish kerak.
- **Tarmoq uzilishi:** chat ochiq turganda internetni 1–2 daqiqaga o'chiring. Holat qatorida "ulanmoqda…" chiqishi kerak. Internet qaytgach "qayta ulandi." chiqib, o'tkazib yuborilgan xabarlar ko'rinishi va buyruqlar ishlashi kerak.
- **Ilova fonga o'tib, qaytganda** ham xuddi shu tekshiriladi.
- **Yangilash:** eski relizni o'rnating, yangi teg chiqqach ilovani oching: "yangi versiya bor" chiqishi, `/update` ruxsat sozlamasini, so'ng o'rnatish oynasini ochishi, yangilangandan keyin sessiya saqlanishi kerak. Yangi reliz bo'lmasa `/update` "eng yangi versiya o'rnatilgan" deydi.
- **Yuklash:** rasm va videoni `/download N` va `⬇ yuklash` tugmasi bilan yuklang. Fayl Fayllar ilovasida `Documents/terminalgram/<chat>/` da, rasm/video galereyada chiqishi kerak. Yuklash paytida boshqa buyruqlar ishlashi, internet uzilsa ~60 s da "yuklanmadi" chiqishi kerak. Android 8–10 da ruxsat oynasi chiqadi, rad etilsa tushunarli xato chiqishi kerak.
- **Tor ekran va katta tizim shrifti:** yon tomonga toshish bo'lmasligi, `/help` va chatlar ro'yxati sig'ishi kerak.
- **Yonboshlab (landscape) ushlanganda:** matn notch ostida qolmasligi kerak.

## Ochiq masalalar

- `FLAG_SECURE` yo'q: skrinshot va "so'nggi ilovalar" oynasida chat ko'rinadi. Qo'shish uchun `MainActivity` da `getWindow().setFlags(FLAG_SECURE, FLAG_SECURE)` yozish kerak. Bu foydalanuvchi uchun skrinshotni ham bloklaydi, shuning uchun avval loyiha egasidan so'rang.
- Sessiya WebView `localStorage` da shifrlanmagan holda turadi (ilovaning yopiq papkasida, zaxira nusxasi olinmaydi). Android Keystore asosidagi shifrlash keyingi qadam bo'lishi mumkin.
- GitHub Actions versiyalari aniq commit SHA'siga mahkamlanmagan. Gradle wrapper'da `distributionSha256Sum` yo'q.
- Tugmalar (`/chats`, `/more` …) hali `/` bilan; yozishda `-` ham ishlaydi.
- `/download` butun faylni xotirada ushlaydi (500 MB cheklov). Juda katta fayllar uchun bo'laklab yozish (`iterDownload` + `appendFile`) keyingi qadam.
