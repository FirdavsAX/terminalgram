# Agentlar uchun qo'llanma

Bu papka terminalgram ustida ishlaydigan AI agentlar (va yangi dasturchilar) uchun. Foydalanuvchiga mo'ljallangan hujjat — repodagi asosiy [README.md](../../README.md).

| Fayl | Nima haqida |
| --- | --- |
| [web.md](web.md) | `src/` + `www/` dagi umumiy web ilova: tuzilish, buyruqlar, ulanish, xabar raqamlari, UI, xavfsizlik, sinash |
| [cli.md](cli.md) | Windows terminali (`cli/`, `davs`): fayllar tuzilishi (papkalar), o'qilgan/o'qilmagan, holat, qulf, `-download` |
| [mobile.md](mobile.md) | Android (Capacitor 9): loyiha, imzolash, CI (`apk.yml`), reliz, cheklovlar |

Desktop (Electron, `desktop/`) xuddi shu `www/` ilovani o'raydi; uning o'ziga xos qismlari `desktop/main.js` va README'ning "Desktop" bo'limida.

## Loyiha nima

terminalgram — terminal uslubidagi Telegram mijozi. Chatlar va xabarlar oddiy matn, boshqaruv buyruqlar bilan (`/chats`, `/open N`, `/reply N matn` …). Rasm, video, animatsiya yo'q: media faqat `[rasm]`, `[video]` belgisi. Telegram bilan [GramJS](https://github.com/gram-js/gramjs) (`telegram` npm paketi) WebSocket orqali gaplashadi.

Bitta kod bazasi, uchta qobiq:

```
src/*.js  --esbuild (build.mjs)-->  www/app.js  +  www/index.html
                                        |
              +-------------------------+-------------------------+
              |                                                   |
   Android APK (Capacitor 9, android/)              Desktop (Electron, desktop/)
```

## Majburiy qoidalar

1. **Secret'lar.** `api_id`, `api_hash`, keystore, parollar, sessiya satrlari hech qachon kodga, commitga, log'ga yoki chatga yozilmaydi. Telegram ochiq joyga chiqqan `api_id` ni bloklaydi (`API_ID_PUBLISHED_FLOOD`) va ilova hamma uchun ishlamay qoladi. CI'da ular faqat GitHub Secrets'dan keladi.
2. **Kod o'zgarishlari PR orqali.** `main` ga to'g'ridan-to'g'ri push qilinmaydi; PR'ni loyiha egasi o'zi merge qiladi.
3. **Foydalanuvchiga ko'rinadigan matnlar o'zbek tilida** (lotin). Kod, izohlar va commit xabarlari ingliz tilida.
4. **DOM'ga faqat `textContent`.** `innerHTML` ishlatilmaydi; CSP qat'iy (qarang: web.md → Xavfsizlik).
5. **Android sozlamalarini saqlang:** imzolash env'lari (`ANDROID_KEYSTORE_FILE` …), versiya env'lari (`APP_VERSION_CODE`, `APP_VERSION_NAME`), `allowBackup="false"` va `dataExtractionRules`.
6. **Node.js 24+** kerak (`package.json` → `engines`). Capacitor CLI 9 eski Node'da ishlamaydi.

## Tez buyruqlar

```bash
npm ci                 # bog'liqliklar
npm run build          # src/ -> www/app.js
npm run sync           # build + npx cap sync android
```

Android APK yig'ish uchun JDK 21 va Android SDK kerak. Ular bo'lmasa, APK faqat CI'da yig'iladi: **Actions → Build APK → Run workflow** (istalgan branch).

## Ishni tekshirish ro'yxati

- [ ] `npm run build` xatosiz.
- [ ] UI o'zgargan bo'lsa: 360–375px va ~1024px kenglikda yon tomonga toshish yo'q (`document.documentElement.scrollWidth === innerWidth`).
- [ ] Mantiq o'zgargan bo'lsa: mock mijoz bilan brauzerda sinalgan (web.md → Sinash).
- [ ] Android'ga tegishli bo'lsa: CI'da Build APK yashil.
- [ ] Yangi buyruq yoki xatti-harakat README'dagi buyruqlar jadvalida yozilgan.
- [ ] PR tavsifida nima sinalgan va nima sinalmagan (masalan, haqiqiy telefon) aniq yozilgan.

**Ikonka:** bitta manba — `tools/make-icons.py` (`>_`, ilova ranglarida). U Android mipmap'larini, `desktop/build/icon.{png,ico}` va `assets/icon.png` ni yozadi; favicon `www/index.html` da data: URI. Dizaynni o'zgartirsangiz skriptni qayta ishga tushiring (`pip install pillow`) va favicon qatorini yangilang.
