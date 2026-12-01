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
// A few times a day (only when online) Android wakes this job. It reads updates.json
// from the website, the same file the app checks, and if there's a newer APK it posts
// one notification. Tapping it opens the app, which shows the "Update available" card.
// Each version is announced once. The app turns this on and off (AppUpdatePlugin.watch),
// following the "Allow notifications" switch in Settings.
public class UpdateWatch extends JobService {
    static final int JOB_ID = 8201, NOTE_ID = 8202;
    static final String PREFS = "ultrahabit_update_watch";
    static final String CHANNEL = "ultrahabit-updates";
    static final long EVERY = 6L * 60 * 60 * 1000; // about every 6 hours

    static void schedule(Context c, String updatesUrl, String filesPrefix, int color) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString("url", updatesUrl)
            .putString("files", filesPrefix)
            .putInt("color", color)
            .apply();
        JobScheduler js = c.getSystemService(JobScheduler.class);
        if (js.getPendingJob(JOB_ID) != null) return; // already set up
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
        JSONObject apk = latest.optJSONObject("apk");
        if (apk == null) return;
        int code = apk.optInt("versionCode", 0);
        String link = apk.optString("url", "");
        if (!link.startsWith(files)) return; // only our own GitHub releases

        PackageInfo info = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
        long installed = Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
        if (code <= installed || code <= p.getInt("announced", 0)) return;

        notify(c, apk.optString("version", ""), apk.optString("notes", ""), p.getInt("color", 0xFFB8F35A));
        p.edit().putInt("announced", code).apply();
    }

    static void notify(Context c, String version, String notes, int color) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "App updates", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("When a new version of UltraHabit is out");
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(c, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap = PendingIntent.getActivity(c, 9, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String body = notes.isEmpty() ? "Tap to update. Your tasks and points stay as they are." : notes;
        Notification.Builder b = (Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c))
            .setSmallIcon(R.drawable.ic_stat_dayline)
            .setColor(color)
            .setContentTitle("Update available · UltraHabit " + version)
            .setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(tap)
            .addAction(new Notification.Action.Builder(null, "Update", tap).build());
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
