package app.dayline.tasks;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import java.text.DateFormat;
import java.util.Date;

// The focus timer outside the app: a live countdown notification, and "Time's up" at the end.
//
//   • The countdown is an ongoing notification with a ticking chronometer, so Android keeps
//     it counting by itself (no service running in the background, no battery cost).
//   • On Android 16+ it asks to be a "Live Update": a countdown chip in the status bar and on
//     the lock screen (the Android version of the Dynamic Island).
//   • An alarm at the end time posts "Time's up" with a Mark done button.
//
// The app (js/timer.js) is the boss: it calls start/stop through FocusTimerPlugin. Buttons
// pressed in the notification are written to prefs, and the app picks them up when it opens.
public class FocusTimer extends BroadcastReceiver {
    static final String PREFS = "ultrahabit_timer";
    static final String CH_LIVE = "ultrahabit-timer";
    static final String CH_ALERT = "ultrahabit-timer-alert";
    static final int ID_LIVE = 8101, ID_ALERT = 8102;
    static final String ACTION_STOP = "app.dayline.tasks.TIMER_STOP";
    static final String ACTION_FINISH = "app.dayline.tasks.TIMER_FINISH";
    static final String EXTRA = "ultrahabitTimer"; // on the intent that opens the app: "done" or "open"
    static final int LIME = 0xFFB8F35A;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel live = new NotificationChannel(CH_LIVE, "Focus timer", NotificationManager.IMPORTANCE_DEFAULT);
        live.setDescription("The countdown while a task timer runs");
        live.setSound(null, null);
        live.enableVibration(false);
        live.setShowBadge(false);
        nm.createNotificationChannel(live);
        NotificationChannel alert = new NotificationChannel(CH_ALERT, "Timer finished", NotificationManager.IMPORTANCE_HIGH);
        alert.setDescription("When a task timer reaches zero");
        alert.enableVibration(true);
        alert.setVibrationPattern(new long[] { 0, 250, 150, 250, 150, 400 });
        nm.createNotificationChannel(alert);
    }

    // Opens the app. what: "open" or "done" (the app then ticks the task).
    static PendingIntent openApp(Context c, String what, int req) {
        Intent i = new Intent(c, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        i.putExtra(EXTRA, what);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static PendingIntent broadcast(Context c, String action, int req) {
        Intent i = new Intent(c, FocusTimer.class).setAction(action);
        return PendingIntent.getBroadcast(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static Notification.Builder builder(Context c, String channel) {
        return Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, channel) : new Notification.Builder(c);
    }

    // Shows the live countdown and sets the alarm for the end.
    static void start(Context c, String taskId, String title, long endAt, long duration, int color) {
        channels(c);
        prefs(c).edit()
            .putString("taskId", taskId)
            .putString("title", title)
            .putLong("endAt", endAt)
            .putLong("duration", duration > 0 ? duration : Math.max(1000, endAt - System.currentTimeMillis()))
            .putBoolean("finished", false)
            .putInt("color", color)
            .apply();
        c.getSystemService(NotificationManager.class).cancel(ID_ALERT);

        // The service keeps the notification counting and draws the island over other apps.
        Intent svc = new Intent(c, TimerService.class);
        prefs(c).edit().remove("error").apply();
        try {
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(svc);
            else c.startService(svc);
        } catch (Exception e) {
            // Couldn't start the service: show the notification without it, and remember why.
            prefs(c).edit().putString("error", "start: " + e.getClass().getSimpleName() + " " + e.getMessage()).apply();
            c.getSystemService(NotificationManager.class).notify(ID_LIVE, live(c));
        }

        // Backup for "Time's up", in case Android stops the service.
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent finish = broadcast(c, ACTION_FINISH, 4);
        if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAt, finish);
        } else {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAt, finish);
        }
    }

    // "24:31" or "1:02:00"
    static String clock(long ms) {
        long s = (ms + 999) / 1000, h = s / 3600, m = (s % 3600) / 60, sec = s % 60;
        return h > 0 ? String.format(java.util.Locale.US, "%d:%02d:%02d", h, m, sec) : String.format(java.util.Locale.US, "%d:%02d", m, sec);
    }

    // The live countdown notification. The service posts it again every second, so the
    // time left is always right, whatever the phone does with the built-in counter.
    static Notification live(Context c) {
        SharedPreferences p = prefs(c);
        String title = p.getString("title", "Focus");
        long endAt = p.getLong("endAt", 0);
        long left = Math.max(0, endAt - System.currentTimeMillis());
        long total = Math.max(1, p.getLong("duration", left));
        int color = left <= 2 * 60 * 1000 ? 0xFFF97316 : p.getInt("color", LIME);
        String ends = DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date(endAt));
        Notification.Builder b = builder(c, CH_LIVE)
            .setSmallIcon(R.drawable.ic_stat_dayline)
            .setColor(color)
            .setContentTitle(clock(left) + " left · " + title)
            .setContentText("Focus timer · ends at " + ends)
            .setWhen(endAt)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setProgress(1000, (int) (1000 * (total - left) / total), false)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_STOPWATCH)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(openApp(c, "open", 1))
            .addAction(new Notification.Action.Builder(null, "Mark done", openApp(c, "done", 2)).build())
            .addAction(new Notification.Action.Builder(null, "Stop", broadcast(c, ACTION_STOP, 3)).build());
        if (Build.VERSION.SDK_INT >= 24) b.setChronometerCountDown(true);
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        if (Build.VERSION.SDK_INT >= 36) {
            // Ask to be a Live Update (status-bar countdown chip). Same key as
            // Notification.EXTRA_REQUEST_PROMOTED_ONGOING, which newer SDKs name.
            Bundle extra = new Bundle();
            extra.putBoolean("android.requestPromotedOngoing", true);
            b.addExtras(extra);
        }
        return b.build();
    }

    // Removes the countdown, the alarm and the "Time's up" message.
    static void stop(Context c) {
        c.getSystemService(AlarmManager.class).cancel(broadcast(c, ACTION_FINISH, 4));
        c.stopService(new Intent(c, TimerService.class));
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.cancel(ID_LIVE);
        nm.cancel(ID_ALERT);
        prefs(c).edit().remove("taskId").remove("title").remove("endAt").remove("finished").apply();
    }

    // A button was pressed: remembered until the app opens and reads it.
    static void remember(Context c, String action) {
        SharedPreferences p = prefs(c);
        p.edit().putString("action", action).putString("actionTask", p.getString("taskId", null)).apply();
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        String a = intent.getAction();
        if (ACTION_STOP.equals(a)) {
            remember(c, "stop");
            stop(c);
        } else if (ACTION_FINISH.equals(a)) {
            finish(c);
        }
    }

    static synchronized void finish(Context c) {
        SharedPreferences p = prefs(c);
        String title = p.getString("title", null);
        if (title == null || p.getBoolean("finished", false)) return; // stopped, or already announced
        p.edit().putBoolean("finished", true).apply();
        channels(c);
        c.stopService(new Intent(c, TimerService.class));
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.cancel(ID_LIVE);
        Notification.Builder b = builder(c, CH_ALERT)
            .setSmallIcon(R.drawable.ic_stat_dayline)
            .setColor(p.getInt("color", LIME))
            .setContentTitle("Time's up ⏱")
            .setContentText("Did you finish “" + title + "”?")
            .setStyle(new Notification.BigTextStyle().bigText("Did you finish “" + title + "”?"))
            .setAutoCancel(true)
            .setCategory(Notification.CATEGORY_ALARM)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(openApp(c, "open", 5))
            .addAction(new Notification.Action.Builder(null, "Mark done", openApp(c, "done", 6)).build());
        if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
        nm.notify(ID_ALERT, b.build());
    }

    // Called by MainActivity when a notification opened the app.
    static void opened(Context c, Intent intent) {
        if (intent == null) return;
        String what = intent.getStringExtra(EXTRA);
        if (what == null) return;
        intent.removeExtra(EXTRA);
        if ("done".equals(what)) {
            remember(c, "done");
            stop(c);
        }
    }
}
