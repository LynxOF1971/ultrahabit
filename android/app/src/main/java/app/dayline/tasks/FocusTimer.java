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
    static void start(Context c, String taskId, String title, long endAt, int color) {
        channels(c);
        prefs(c).edit()
            .putString("taskId", taskId)
            .putString("title", title)
            .putLong("endAt", endAt)
            .putBoolean("finished", false)
            .putInt("color", color)
            .apply();
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.cancel(ID_ALERT);

        long left = endAt - System.currentTimeMillis();
        String ends = DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date(endAt));
        Notification.Builder b = builder(c, CH_LIVE)
            .setSmallIcon(R.drawable.ic_stat_dayline)
            .setColor(color)
            .setContentTitle(title)
            .setContentText("Focus timer · ends at " + ends)
            .setSubText("Focus")
            .setWhen(endAt)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_STOPWATCH)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(openApp(c, "open", 1))
            .addAction(new Notification.Action.Builder(null, "Mark done", openApp(c, "done", 2)).build())
            .addAction(new Notification.Action.Builder(null, "Stop", broadcast(c, ACTION_STOP, 3)).build());
        if (Build.VERSION.SDK_INT >= 24) b.setChronometerCountDown(true);
        if (Build.VERSION.SDK_INT >= 26) b.setTimeoutAfter(Math.max(1000, left + 1500));
        if (Build.VERSION.SDK_INT >= 36) {
            // Ask to be a Live Update (status-bar countdown chip). Same key as
            // Notification.EXTRA_REQUEST_PROMOTED_ONGOING, which newer SDKs name.
            Bundle extra = new Bundle();
            extra.putBoolean("android.requestPromotedOngoing", true);
            b.addExtras(extra);
        }
        nm.notify(ID_LIVE, b.build());

        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent finish = broadcast(c, ACTION_FINISH, 4);
        if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAt, finish);
        } else {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAt, finish);
        }
    }

    // Removes the countdown, the alarm and the "Time's up" message.
    static void stop(Context c) {
        c.getSystemService(AlarmManager.class).cancel(broadcast(c, ACTION_FINISH, 4));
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

    static void finish(Context c) {
        SharedPreferences p = prefs(c);
        String title = p.getString("title", null);
        if (title == null) return; // stopped meanwhile
        p.edit().putBoolean("finished", true).apply();
        channels(c);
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
