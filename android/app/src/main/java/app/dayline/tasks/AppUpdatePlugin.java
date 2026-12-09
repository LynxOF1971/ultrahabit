package app.dayline.tasks;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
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
import java.net.HttpURLConnection;
import java.net.URL;

// Full app (APK) updates, used by www/js/updater.js.
//   info()                 → the installed version (versionCode / versionName)
//   install({ url })       → downloads the APK and opens Android's installer.
// Android then shows "Do you want to update this app?" and the user taps Install.
// Updates only install if they're signed with the same key, so data is kept and
// nobody else can push a fake update.
@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {

    @PluginMethod
    public void info(PluginCall call) {
        try {
            Context ctx = getContext();
            PackageInfo p = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            JSObject r = new JSObject();
            r.put("versionCode", Build.VERSION.SDK_INT >= 28 ? (int) p.getLongVersionCode() : p.versionCode);
            r.put("versionName", p.versionName);
            call.resolve(r);
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    // Background "Update available" notification (UpdateWatch).
    //   watch({ enabled, url, files, color, web })
    @PluginMethod
    public void watch(PluginCall call) {
        Context ctx = getContext();
        if (!call.getBoolean("enabled", true)) {
            UpdateWatch.cancel(ctx);
            call.resolve();
            return;
        }
        String url = call.getString("url"), files = call.getString("files");
        if (url == null || files == null || !url.startsWith("https://")) {
            call.reject("Bad update link");
            return;
        }
        UpdateWatch.schedule(ctx, url, files, Art.parse(call.getString("color"), 0xFFB8F35A), call.getString("web"));
        call.resolve();
    }

    // Reads updates.json with Android's own downloader, so the check doesn't depend on the
    // web page's fetch (cache, service worker, cross-site rules).  latest({ url }) → { text }
    @PluginMethod
    public void latest(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !url.startsWith("https://")) {
            call.reject("Bad update link");
            return;
        }
        new Thread(() -> {
            try {
                JSObject r = new JSObject();
                r.put("text", UpdateWatch.fetch(url));
                call.resolve(r);
            } catch (Exception e) {
                call.reject(e.getClass().getSimpleName() + ": " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void install(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !url.startsWith("https://")) {
            call.reject("Bad update link");
            return;
        }
        Context ctx = getContext();
        // Android 8+: the user must allow Dayline to install apps once.
        if (Build.VERSION.SDK_INT >= 26 && !ctx.getPackageManager().canRequestPackageInstalls()) {
            Intent allow = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName()));
            allow.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(allow);
            call.reject("Allow UltraHabit to install updates, then tap Update again.", "NEEDS_PERMISSION");
            return;
        }
        new Thread(() -> {
            try {
                File dir = new File(ctx.getCacheDir(), "updates");
                dir.mkdirs();
                File apk = new File(dir, "update.apk");
                download(url, apk);
                Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apk);
                Intent open = new Intent(Intent.ACTION_VIEW);
                open.setDataAndType(uri, "application/vnd.android.package-archive");
                open.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(open);
                call.resolve();
            } catch (Exception e) {
                call.reject("Download failed. Check your internet and try again.");
            }
        }).start();
    }

    private void download(String link, File out) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(link).openConnection();
        c.setInstanceFollowRedirects(true);
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
        long total = c.getContentLengthLong();
        long done = 0;
        int lastPercent = -1;
        try (InputStream in = c.getInputStream(); FileOutputStream fo = new FileOutputStream(out)) {
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) {
                fo.write(buf, 0, n);
                done += n;
                if (total > 0) {
                    int percent = (int) (done * 100 / total);
                    if (percent != lastPercent) {
                        lastPercent = percent;
                        JSObject p = new JSObject();
                        p.put("percent", percent);
                        notifyListeners("progress", p);
                    }
                }
            }
        } finally {
            c.disconnect();
        }
    }
}
