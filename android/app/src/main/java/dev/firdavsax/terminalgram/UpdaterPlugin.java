package dev.firdavsax.terminalgram;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * In-app update: downloads a release APK of this project and hands it to the Android
 * installer. The user always confirms the install, and Android installs it only if it
 * is signed with the same key as the installed app.
 */
@CapacitorPlugin(name = "Updater")
public class UpdaterPlugin extends Plugin {

    // Only release assets of this repository are ever downloaded.
    private static final String ALLOWED = "https://github.com/FirdavsAX/terminalgram/releases/download/";
    private static final long MAX_SIZE = 200L * 1024 * 1024;
    private static final String FILE = "terminalgram-update.apk";
    // Release download URLs are not the GitHub API, so they have no 60-requests-per-hour limit.
    private static final String LATEST_JSON = "https://github.com/FirdavsAX/terminalgram/releases/latest/download/latest-android.json";

    private volatile boolean busy = false;

    private File apkFile() {
        File dir = new File(getContext().getCacheDir(), "updates");
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        return new File(dir, FILE);
    }

    @PluginMethod
    public void getInfo(PluginCall call) {
        try {
            PackageManager pm = getContext().getPackageManager();
            PackageInfo info = pm.getPackageInfo(getContext().getPackageName(), 0);
            JSObject r = new JSObject();
            r.put("versionName", info.versionName);
            r.put("versionCode", Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode);
            r.put("canInstall", pm.canRequestPackageInstalls());
            call.resolve(r);
        } catch (Exception e) {
            call.reject("versiya aniqlanmadi");
        }
    }

    /** Opens url, following redirects only within GitHub over https. Caller disconnects. */
    private static HttpURLConnection open(String url, String accept) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(20000);
        c.setReadTimeout(30000);
        c.setInstanceFollowRedirects(true);
        c.setRequestProperty("Accept", accept);
        c.getResponseCode();
        URL end = c.getURL();
        String host = end.getHost();
        if (!"https".equals(end.getProtocol()) || !(host.equals("github.com") || host.endsWith(".githubusercontent.com"))) {
            c.disconnect();
            throw new Exception("kutilmagan manzil: " + host);
        }
        return c;
    }

    /** Reads latest-android.json of the latest release: { json } (null when that release has none). */
    @PluginMethod
    public void latest(PluginCall call) {
        new Thread(() -> {
            HttpURLConnection c = null;
            try {
                c = open(LATEST_JSON, "application/json");
                int code = c.getResponseCode();
                JSObject r = new JSObject();
                if (code == 404) { r.put("json", null); call.resolve(r); return; }
                if (code != 200) throw new Exception("GitHub javobi " + code);
                StringBuilder sb = new StringBuilder();
                try (InputStream in = c.getInputStream()) {
                    byte[] buf = new byte[4096];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        if (sb.length() + n > 16384) throw new Exception("yangilanish ma'lumoti juda katta");
                        sb.append(new String(buf, 0, n, java.nio.charset.StandardCharsets.UTF_8));
                    }
                }
                r.put("json", sb.toString());
                call.resolve(r);
            } catch (java.io.IOException e) {
                call.reject("GitHub'ga ulanib bo'lmadi. Internetni tekshiring");
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "tekshirib bo'lmadi");
            } finally {
                if (c != null) c.disconnect();
            }
        }).start();
    }

    /** { url, size, sha256 } -> downloads to the app cache, checks size and SHA-256. Emits "progress". */
    @PluginMethod
    public void download(PluginCall call) {
        final String url = call.getString("url", "");
        // PluginCall.getLong() returns the default for a JSON number that parsed as an Integer
        // (every APK under 2 GB), which made every update fail with "noto'g'ri fayl hajmi".
        final long size = call.getData().optLong("size", 0L);
        final String sha = call.getString("sha256", "").toLowerCase();
        if (!url.startsWith(ALLOWED) || !url.endsWith(".apk") || url.contains("..")) { call.reject("ruxsat etilmagan manzil"); return; }
        if (size <= 0 || size > MAX_SIZE) { call.reject("noto'g'ri fayl hajmi"); return; }
        if (!sha.matches("[0-9a-f]{64}")) { call.reject("relizda SHA-256 yo'q"); return; }
        if (busy) { call.reject("yangilanish allaqachon yuklanmoqda"); return; }
        busy = true;
        new Thread(() -> {
            File out = apkFile();
            File part = new File(out.getPath() + ".part");
            HttpURLConnection c = null;
            try {
                c = open(url, "application/octet-stream"); // redirects only within GitHub
                int code = c.getResponseCode();
                if (code != 200) throw new Exception("server javobi " + code);
                MessageDigest md = MessageDigest.getInstance("SHA-256");
                long got = 0;
                long lastEmit = 0;
                try (InputStream in = c.getInputStream(); OutputStream os = new FileOutputStream(part)) {
                    byte[] buf = new byte[64 * 1024];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        got += n;
                        if (got > size) throw new Exception("fayl kutilganidan katta");
                        md.update(buf, 0, n);
                        os.write(buf, 0, n);
                        long now = System.currentTimeMillis();
                        if (now - lastEmit > 250) {
                            lastEmit = now;
                            JSObject p = new JSObject();
                            p.put("got", got);
                            p.put("total", size);
                            notifyListeners("progress", p);
                        }
                    }
                }
                if (got != size) throw new Exception("fayl to'liq yuklanmadi");
                StringBuilder hex = new StringBuilder();
                for (byte b : md.digest()) hex.append(String.format("%02x", b));
                if (!hex.toString().equals(sha)) throw new Exception("SHA-256 mos kelmadi: fayl buzilgan yoki almashtirilgan");
                if (out.exists() && !out.delete()) throw new Exception("eski faylni o'chirib bo'lmadi");
                if (!part.renameTo(out)) throw new Exception("faylni saqlab bo'lmadi");
                call.resolve();
            } catch (Exception e) {
                //noinspection ResultOfMethodCallIgnored
                part.delete();
                call.reject(e.getMessage() != null ? e.getMessage() : "yuklab bo'lmadi");
            } finally {
                if (c != null) c.disconnect();
                busy = false;
            }
        }).start();
    }

    /** Opens the system installer for the downloaded APK, or the "install unknown apps" setting. */
    @PluginMethod
    public void install(PluginCall call) {
        File apk = apkFile();
        if (!apk.exists()) { call.reject("avval yangilanishni yuklab oling"); return; }
        JSObject r = new JSObject();
        if (!getContext().getPackageManager().canRequestPackageInstalls()) {
            Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
            s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(s);
            r.put("needsPermission", true);
            call.resolve(r);
            return;
        }
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        r.put("needsPermission", false);
        call.resolve(r);
    }
}
