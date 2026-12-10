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
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import org.json.JSONObject;

// The focus timer outside the app: a live countdown notification, and "Time's up" at the end.
//
//   • The countdown is an ongoing notification, posted again every second by TimerService.
//   • On Android 16+ it asks to be a "Live Update": a countdown chip in the status bar, on
//     the lock screen and on the always-on display (the Android version of the Dynamic Island).
//   • Pause / Resume / Skip / Stop work right in the notification and on the Pomodoro widget,
//     without opening the app. Pomodoro moves on to the next phase by itself (Pomodoro.java).
//   • An alarm at the end time posts "Time's up" with a Mark done button.
//
// The app (js/timer.js) starts and stops timers through FocusTimerPlugin. When a button here
// changes the timer, "stamp" is set and the app copies the timer back when it opens.
public class FocusTimer extends BroadcastReceiver {
    static final String PREFS = "ultrahabit_timer";
    static final String CH_LIVE = "ultrahabit-timer";
    static final String CH_ALERT = "ultrahabit-timer-alert";
    static final int ID_LIVE = 8101, ID_ALERT = 8102;
    static final String ACTION_STOP = "app.dayline.tasks.TIMER_STOP";
    static final String ACTION_FINISH = "app.dayline.tasks.TIMER_FINISH";
    static final String ACTION_PAUSE = "app.dayline.tasks.TIMER_PAUSE";
    static final String ACTION_RESUME = "app.dayline.tasks.TIMER_RESUME";
    static final String ACTION_POMO_NEXT = "app.dayline.tasks.POMO_NEXT";   // skip / start the next phase
    static final String ACTION_POMO_MAIN = "app.dayline.tasks.POMO_MAIN";   // widget: start, pause or resume
    static final String EXTRA = "ultrahabitTimer"; // on the intent that opens the app: "done" or "open"
    static final int LIME = 0xFFB8F35A, ORANGE = 0xFFF97316, BREAK = 0xFF5EEAD4;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel live = new NotificationChannel(CH_LIVE, "Focus timer", NotificationManager.IMPORTANCE_DEFAULT);
        live.setDescription("The countdown while a task timer or Pomodoro runs");
        live.setSound(null, null);
        live.enableVibration(false);
        live.setShowBadge(false);
        live.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(live);
        NotificationChannel alert = new NotificationChannel(CH_ALERT, "Timer finished", NotificationManager.IMPORTANCE_HIGH);
        alert.setDescription("When a task timer or Pomodoro phase reaches zero");
        alert.enableVibration(true);
        alert.setVibrationPattern(new long[] { 0, 250, 150, 250, 150, 400 });
        alert.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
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

    static boolean paused(Context c) {
        SharedPreferences p = prefs(c);
        return p.getString("taskId", null) != null && p.getBoolean("paused", false);
    }

    // Time left in ms (the saved time while paused).
    static long left(Context c) {
        SharedPreferences p = prefs(c);
        if (p.getBoolean("paused", false)) return Math.max(0, p.getLong("left", 0));
        return Math.max(0, p.getLong("endAt", 0) - System.currentTimeMillis());
    }

    // A button on the phone changed the timer: the app copies it when it opens.
    static void stamp(Context c) {
        prefs(c).edit().putLong("stamp", System.currentTimeMillis()).apply();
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
            .putBoolean("paused", false)
            .putLong("left", 0)
            .putInt("color", color)
            .remove("error")
            .apply();
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.cancel(ID_ALERT);

        // The service keeps the notification counting and draws the island over other apps.
        Intent svc = new Intent(c, TimerService.class);
        try {
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(svc);
            else c.startService(svc);
        } catch (Exception e) {
            // Couldn't start the service: show the notification without it, and remember why.
            prefs(c).edit().putString("error", "start: " + e.getClass().getSimpleName() + " " + e.getMessage()).apply();
            nm.notify(ID_LIVE, live(c));
        }

        // Backup for "Time's up", in case Android stops the service.
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent finish = broadcast(c, ACTION_FINISH, 4);
        if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAt, finish);
        } else {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAt, finish);
        }
        PomodoroWidget.refresh(c);
        PriorityTask.show(c); // repost without the island request, so the countdown shows there
    }

    // A paused timer: the notification stays with Resume, nothing counts down.
    static void startPaused(Context c, String taskId, String title, long left, long duration, int color) {
        channels(c);
        prefs(c).edit()
            .putString("taskId", taskId)
            .putString("title", title)
            .putLong("endAt", 0)
            .putLong("duration", Math.max(1000, duration))
            .putBoolean("finished", false)
            .putBoolean("paused", true)
            .putLong("left", Math.max(1000, left))
            .putInt("color", color)
            .apply();
        showPaused(c);
    }

    private static void showPaused(Context c) {
        c.getSystemService(AlarmManager.class).cancel(broadcast(c, ACTION_FINISH, 4));
        c.stopService(new Intent(c, TimerService.class));
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.cancel(ID_ALERT);
        nm.notify(ID_LIVE, live(c));
        PomodoroWidget.refresh(c);
    }

    static void pause(Context c) {
        SharedPreferences p = prefs(c);
        if (p.getString("taskId", null) == null || p.getBoolean("paused", false) || p.getBoolean("finished", false)) return;
        long left = left(c);
        if (left <= 0) return;
        p.edit().putBoolean("paused", true).putLong("left", left).putLong("endAt", 0).apply();
        showPaused(c);
    }

    static void resume(Context c) {
        SharedPreferences p = prefs(c);
        if (!paused(c)) return;
        long left = Math.max(1000, p.getLong("left", 0));
        start(c, p.getString("taskId", null), p.getString("title", "Focus"), System.currentTimeMillis() + left,
            p.getLong("duration", left), p.getInt("color", LIME));
    }

    // "24:31" or "1:02:00"
    static String clock(long ms) {
        long s = (ms + 999) / 1000, h = s / 3600, m = (s % 3600) / 60, sec = s % 60;
        return h > 0 ? String.format(java.util.Locale.US, "%d:%02d:%02d", h, m, sec) : String.format(java.util.Locale.US, "%d:%02d", m, sec);
    }

    static Notification.Action action(String label, PendingIntent pi) {
        return new Notification.Action.Builder(null, label, pi).build();
    }

    // The live countdown notification (also the paused one). The service posts it again
    // every second, so the time left is always right.
    static Notification live(Context c) {
        SharedPreferences p = prefs(c);
        String title = p.getString("title", "Focus");
        boolean isPaused = p.getBoolean("paused", false);
        boolean pomo = Pomodoro.ID.equals(p.getString("taskId", null));
        long endAt = p.getLong("endAt", 0);
        long left = left(c);
        long total = Math.max(1, p.getLong("duration", left));
        JSONObject ps = pomo ? Pomodoro.load(c) : null;
        boolean onBreak = ps != null && !"focus".equals(ps.optString("phase"));
        int color = isPaused ? 0xFF9FB3A8 : onBreak ? BREAK : left <= 2 * 60 * 1000 ? ORANGE : p.getInt("color", LIME);

        String head = isPaused ? "Paused · " + clock(left) + " left" : clock(left) + " left · " + title;
        String sub;
        if (pomo) {
            int focused = Pomodoro.focusedToday(c);
            sub = (isPaused ? title + " · " : onBreak ? "Breathe, stand up, drink water · " : "Phone away · ")
                + focused + " focus round" + (focused == 1 ? "" : "s") + " today";
        } else {
            sub = isPaused ? title : "Focus timer · ends at " + DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date(endAt));
        }

        Notification.Builder b = builder(c, CH_LIVE)
            .setSmallIcon(R.drawable.ic_stat_dayline)
            .setColor(color)
            .setContentTitle(head)
            .setContentText(sub)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_STOPWATCH)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(openApp(c, "open", 1));
        if (!isPaused) {
            b.setWhen(endAt).setShowWhen(true).setUsesChronometer(true);
            if (Build.VERSION.SDK_INT >= 24) b.setChronometerCountDown(true);
        } else {
            b.setShowWhen(false);
        }

        // Buttons: pause/resume, then skip (Pomodoro) or mark done, then stop.
        b.addAction(isPaused ? action("Resume", broadcast(c, ACTION_RESUME, 7)) : action("Pause", broadcast(c, ACTION_PAUSE, 8)));
        b.addAction(pomo ? action(onBreak ? "Skip break" : "Skip", broadcast(c, ACTION_POMO_NEXT, 9)) : action("Mark done", openApp(c, "done", 2)));
        b.addAction(action("Stop", broadcast(c, ACTION_STOP, 3)));

        int done = (int) (1000 * (total - left) / total);
        boolean styled = false;
        if (Build.VERSION.SDK_INT >= 36) {
            try {
                // Live Update progress bar. Pomodoro: the whole set of four, focus and breaks in their own colours.
                Notification.ProgressStyle ps2 = new Notification.ProgressStyle().setStyledByProgress(true);
                if (pomo) {
                    List<Notification.ProgressStyle.Segment> segs = new ArrayList<>();
                    int focusColor = p.getInt("color", LIME);
                    for (int r = 1; r <= Pomodoro.ROUNDS; r++) {
                        segs.add(new Notification.ProgressStyle.Segment(25).setColor(focusColor));
                        segs.add(new Notification.ProgressStyle.Segment(r < Pomodoro.ROUNDS ? 5 : 15).setColor(BREAK));
                    }
                    ps2.setProgressSegments(segs).setProgress(Pomodoro.cycleDone(ps, left, total));
                } else {
                    List<Notification.ProgressStyle.Segment> segs = new ArrayList<>();
                    segs.add(new Notification.ProgressStyle.Segment(1000).setColor(color));
                    ps2.setProgressSegments(segs).setProgress(done);
                }
                b.setStyle(ps2);
                styled = true;
            } catch (Throwable ignored) {}
            // Ask to be a Live Update (status-bar chip, lock screen, always-on display).
            Bundle extra = new Bundle();
            extra.putBoolean("android.requestPromotedOngoing", true);
            extra.putString("android.shortCriticalText", isPaused ? "Paused" : clock(left));
            b.addExtras(extra);
        }
        if (!styled) b.setProgress(1000, done, false);
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    // Removes the countdown, the alarm and the "Time's up" message.
    static void stop(Context c) {
        c.getSystemService(AlarmManager.class).cancel(broadcast(c, ACTION_FINISH, 4));
        c.stopService(new Intent(c, TimerService.class));
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.cancel(ID_LIVE);
        nm.cancel(ID_ALERT);
        prefs(c).edit().remove("taskId").remove("title").remove("endAt").remove("finished").remove("paused").remove("left").apply();
        PomodoroWidget.refresh(c);
        PriorityTask.show(c);
    }

    // A button was pressed: remembered until the app opens and reads it.
    static void remember(Context c, String action) {
        SharedPreferences p = prefs(c);
        p.edit().putString("action", action).putString("actionTask", p.getString("taskId", null)).apply();
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        String a = intent.getAction();
        if (a == null) return;
        switch (a) {
            case ACTION_STOP:
                remember(c, "stop");
                stop(c);
                stamp(c);
                break;
            case ACTION_FINISH:
                finish(c);
                break;
            case ACTION_PAUSE:
                pause(c);
                stamp(c);
                break;
            case ACTION_RESUME:
                resume(c);
                stamp(c);
                break;
            case ACTION_POMO_NEXT:
                if (Pomodoro.active(c)) {
                    Pomodoro.next(c);
                    stamp(c);
                }
                break;
            case ACTION_POMO_MAIN: {
                // Widget's big button: start a set, pause, resume, or start the next phase.
                SharedPreferences p = prefs(c);
                String id = p.getString("taskId", null);
                if (id == null) Pomodoro.begin(c);
                else if (!Pomodoro.ID.equals(id)) break; // another timer runs: leave it alone
                else if (p.getBoolean("finished", false)) Pomodoro.next(c);
                else if (p.getBoolean("paused", false)) resume(c);
                else pause(c);
                stamp(c);
                break;
            }
            default:
        }
    }

    // A timer is counting (or paused): it owns the island, so the priority word steps aside.
    static boolean holdsIsland(Context c) {
        SharedPreferences p = prefs(c);
        return p.getString("taskId", null) != null && !p.getBoolean("finished", false);
    }

    static synchronized void finish(Context c) {
        SharedPreferences p = prefs(c);
        String title = p.getString("title", null);
        if (title == null || p.getBoolean("finished", false) || p.getBoolean("paused", false)) return; // stopped, paused, or already announced
        p.edit().putBoolean("finished", true).apply();
        channels(c);
        c.stopService(new Intent(c, TimerService.class));
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.cancel(ID_LIVE);
        boolean pomo = Pomodoro.ID.equals(p.getString("taskId", null));
        Notification.Builder b = builder(c, CH_ALERT)
            .setSmallIcon(R.drawable.ic_stat_dayline)
            .setColor(p.getInt("color", LIME))
            .setAutoCancel(true)
            .setCategory(Notification.CATEGORY_ALARM)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(openApp(c, "open", 5));
        if (pomo) {
            JSONObject s = Pomodoro.load(c);
            boolean wasFocus = "focus".equals(s.optString("phase"));
            boolean longNext = wasFocus && s.optInt("round", 1) >= Pomodoro.ROUNDS;
            String text = wasFocus
                ? (longNext ? "Four rounds done. Take a 15 min break." : "Nice work. Take a 5 min break.")
                : "Break over. Ready for focus round " + ("long".equals(s.optString("phase")) ? 1 : s.optInt("round", 1) + 1) + "?";
            b.setContentTitle(wasFocus ? "Focus round done ✓" : "Break over")
                .setContentText(text)
                .addAction(action(wasFocus ? "Start break" : "Start focus", broadcast(c, ACTION_POMO_NEXT, 10)))
                .addAction(action("Stop", broadcast(c, ACTION_STOP, 11)));
        } else {
            b.setContentTitle("Time's up ⏱")
                .setContentText("Did you finish “" + title + "”?")
                .setStyle(new Notification.BigTextStyle().bigText("Did you finish “" + title + "”?"))
                .addAction(action("Mark done", openApp(c, "done", 6)));
        }
        if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
        nm.notify(ID_ALERT, b.build());
        PomodoroWidget.refresh(c);
        PriorityTask.show(c); // the priority word gets the island back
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
