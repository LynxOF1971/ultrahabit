package app.dayline.tasks;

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

// The priority task: one task the user pinned, shown until it's finished or deleted.
//
//   • An ongoing notification, public on the lock screen.
//   • On Android 16+ it asks to be a Live Update, which phones show as a status-bar chip,
//     on the lock screen and always-on display (ColorOS puts it in its camera pill).
//   • Swiping it away brings it straight back (delete intent), and so do a restart
//     and an app update. Only the app removes it: when the task is done or deleted.
//   • "Mark done" opens the app, which ticks the task (js/priority.js).
public class PriorityTask extends BroadcastReceiver {
    static final String PREFS = "ultrahabit_priority";
    static final String CHANNEL = "ultrahabit-priority";
    static final int ID = 8301;
    static final String ACTION_BACK = "app.dayline.tasks.PRIORITY_BACK";
    static final String EXTRA = "ultrahabitPriority"; // on the intent that opens the app: "done" or "open"

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void set(Context c, String taskId, String title, int color) {
        prefs(c).edit().putString("taskId", taskId).putString("title", title).putInt("color", color).apply();
        show(c);
    }

    static void clear(Context c) {
        prefs(c).edit().remove("taskId").remove("title").apply();
        c.getSystemService(NotificationManager.class).cancel(ID);
    }

    // Posts the notification again (after it was swiped away, a restart or an update).
    static void show(Context c) {
        SharedPreferences p = prefs(c);
        String title = p.getString("title", null);
        if (title == null) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Priority task", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("Your priority task, until it's done");
            ch.setSound(null, null);
            ch.enableVibration(false);
            ch.setShowBadge(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        Notification.Builder b = (Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c))
            .setSmallIcon(R.drawable.ic_stat_dayline)
            .setColor(p.getInt("color", FocusTimer.LIME))
            .setContentTitle(title)
            .setContentText("Priority · stays here until it's done")
            .setStyle(new Notification.BigTextStyle().bigText("Priority · stays here until it's done"))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setCategory(Notification.CATEGORY_REMINDER)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(openApp(c, "open", 21))
            .setDeleteIntent(PendingIntent.getBroadcast(c, 22, new Intent(c, PriorityTask.class).setAction(ACTION_BACK),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
            .addAction(new Notification.Action.Builder(null, "Mark done", openApp(c, "done", 23)).build());
        if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_LOW);
        if (Build.VERSION.SDK_INT >= 36) {
            // Live Update request, and the short text in the status-bar chip
            // (Notification.EXTRA_REQUEST_PROMOTED_ONGOING / setShortCriticalText).
            Bundle extra = new Bundle();
            extra.putBoolean("android.requestPromotedOngoing", true);
            extra.putString("android.shortCriticalText", "Priority");
            b.addExtras(extra);
        }
        nm.notify(ID, b.build());
    }

    static PendingIntent openApp(Context c, String what, int req) {
        Intent i = new Intent(c, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        i.putExtra(EXTRA, what);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    // Called by MainActivity when a notification opened the app. "Mark done" is
    // remembered until the app reads it (FocusTimerPlugin.priorityStatus).
    static void opened(Context c, Intent intent) {
        if (intent == null) return;
        String what = intent.getStringExtra(EXTRA);
        if (what == null) return;
        intent.removeExtra(EXTRA);
        if ("done".equals(what)) prefs(c).edit().putString("action", "done").putString("actionTask", prefs(c).getString("taskId", null)).apply();
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        // Swiped away, phone restarted or app updated: put it back.
        show(c);
    }
}
