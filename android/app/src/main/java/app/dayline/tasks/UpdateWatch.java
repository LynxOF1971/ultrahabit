package app.dayline.tasks;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.os.Build;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;

// "Update available" notification, even when UltraHabit is closed. No server needed.
//
// Every few hours (only when online) Android wakes this job. It reads updates.json
// from the website, the same file the app checks. A newer APK, or newer screens (web part)
// that this APK can run, gets one notification with a short brief of what's new.
// Tapping it opens the app, which updates. Each version is announced once.
public class UpdateWatch extends JobService {
    static final int JOB_ID = 8201, NOTE_ID = 8202;
    static final String PREFS = "ultrahabit_update_watch";
    static final String CHANNEL = "ultrahabit-updates";
    static final long EVERY = 3L * 60 * 60 * 1000; // about every 3 hours

    static void schedule(Context c, String updatesUrl, String filesPrefix, int color, String webVersion) {
        SharedPreferences.Editor e = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString("url", updatesUrl)
            .putString("files", filesPrefix)
            .putInt("color", color);
        if (webVersion != null) e.putString("web", webVersion);
        e.apply();
        JobScheduler js = c.getSystemService(JobScheduler.class);
        JobInfo pending = js.getPendingJob(JOB_ID);
        if (pending != null && pending.getIntervalMillis() == EVERY) return; // already set up
        JobInfo job = new JobInfo.Builder(JOB_ID, new ComponentName(c, UpdateWatch.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPeriodic(EVERY)
            .setPersisted(true) // keeps going after the phone restarts
            .build();
        js.schedule(job);
    }

    static void cancel(Context c) {
        c.getSystemService(JobScheduler.class).cancel(JOB_ID);
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            try {
                check(getApplicationContext());
            } catch (Exception ignored) {
                // offline or GitHub busy: try again next time
            }
            jobFinished(params, false);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }

    static void check(Context c) throws Exception {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String url = p.getString("url", null);
        String files = p.getString("files", null);
        if (url == null || files == null) return;

        JSONObject latest = new JSONObject(fetch(url + "?t=" + System.currentTimeMillis()));
        PackageInfo info = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
        long installed = Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
        int color = p.getInt("color", 0xFFB8F35A);

        JSONObject apk = latest.optJSONObject("apk");
        if (apk != null && apk.optString("url", "").startsWith(files)) { // only our own GitHub releases
            int code = apk.optInt("versionCode", 0);
            if (code > installed) {
                if (code > p.getInt("announced", 0)) {
                    notify(c, apk.optString("version", ""), apk.optString("notes", ""), color, true);
                    p.edit().putInt("announced", code).apply();
                }
                return;
            }
        }

        // New screens (no reinstall): the app downloads them itself when opened.
        JSONObject web = latest.optJSONObject("web");
        String have = p.getString("web", null);
        if (web == null || have == null || !web.optString("url", "").startsWith(files)) return;
        String v = web.optString("version", "");
        if (web.optInt("minNative", 0) > installed || newer(v, have) <= 0 || newer(v, p.getString("announcedWeb", "0")) <= 0) return;
        notify(c, v, web.optString("notes", ""), color, false);
        p.edit().putString("announcedWeb", v).apply();
    }

    // "1.10.2" vs "1.9.0" → 1
    static int newer(String a, String b) {
        String[] x = a.split("\\."), y = b.split("\\.");
        for (int i = 0; i < Math.max(x.length, y.length); i++) {
            int d = num(x, i) - num(y, i);
            if (d != 0) return Integer.signum(d);
        }
        return 0;
    }

    static int num(String[] parts, int i) {
        try {
            return i < parts.length ? Integer.parseInt(parts[i].trim()) : 0;
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    static void notify(Context c, String version, String notes, int color, boolean install) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "App updates", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("When a new version of UltraHabit is out");
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(c, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap = PendingIntent.getActivity(c, 9, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String foot = install ? "Tap to update. Your tasks, notes and points stay as they are." : "Open UltraHabit to get it. It updates by itself.";
        String body = notes.isEmpty() ? foot : "What's new: " + notes + "\n\n" + foot;
        Notification.Builder b = (Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c))
            .setSmallIcon(R.drawable.ic_stat_dayline)
            .setColor(color)
            .setContentTitle((install ? "Update available · UltraHabit " : "New in UltraHabit ") + version)
            .setContentText(notes.isEmpty() ? foot : notes)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(tap)
            .addAction(new Notification.Action.Builder(null, install ? "Update" : "Open", tap).build());
        if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
        nm.notify(NOTE_ID, b.build());
    }

    static String fetch(String link) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(link).openConnection();
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(15000);
        conn.setUseCaches(false);
        try {
            if (conn.getResponseCode() != 200) throw new Exception("HTTP " + conn.getResponseCode());
            try (InputStream in = conn.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                return out.toString("UTF-8");
            }
        } finally {
            conn.disconnect();
        }
    }
}
