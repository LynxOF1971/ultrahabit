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
import org.json.JSONArray;
import org.json.JSONObject;

// Priority tasks: up to three tasks the user pinned, shown until they're finished or deleted.
//
//   • One ongoing notification each, public on the lock screen, in the order they were pinned.
//   • The first asks to be a Live Update on Android 16+, which phones show as a status-bar
//     chip, on the lock screen and always-on display (ColorOS puts it in its camera pill).
//     The chip shows one word from the task ("Go bazar and buy fruits" → "Fruits"),
//     worked out by the app (js/priority.js keyword).
//   • Swiping one away brings it straight back (delete intent), and so do a restart
//     and an app update. Only the app removes them: when the task is done or deleted.
//   • "Mark done" opens the app, which ticks that task (js/priority.js donePressed).
public class PriorityTask extends BroadcastReceiver {
    static final String PREFS = "ultrahabit_priority";
    static final String CHANNEL = "ultrahabit-priority";
    static final int ID = 8301, MAX = 3; // notification ids 8301–8303
    static final String ACTION_BACK = "app.dayline.tasks.PRIORITY_BACK";
    static final String EXTRA = "ultrahabitPriority"; // on the intent that opens the app: "open" or "done:<taskId>"

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    // items: [{ taskId, title, label }] in order. Empty clears them all.
    static void set(Context c, JSONArray items, int color) {
        prefs(c).edit().putString("items", items.toString()).putInt("color", color).remove("taskId").remove("title").apply();
        show(c);
    }

    static JSONArray items(Context c) {
        SharedPreferences p = prefs(c);
        try {
            String json = p.getString("items", null);
            if (json != null) return new JSONArray(json);
            // 1.34 and older kept one task
            String id = p.getString("taskId", null), title = p.getString("title", null);
            JSONArray a = new JSONArray();
            if (id != null && title != null) a.put(new JSONObject().put("taskId", id).put("title", title).put("label", "Priority"));
            return a;
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    // Posts the notifications again (after one was swiped away, a restart or an update).
    static void show(Context c) {
        SharedPreferences p = prefs(c);
        JSONArray items = items(c);
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        for (int i = items.length(); i < MAX; i++) nm.cancel(ID + i);
        if (items.length() == 0) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Priority tasks", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("Your priority tasks, until they're done");
            ch.setSound(null, null);
            ch.enableVibration(false);
            ch.setShowBadge(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        int n = Math.min(items.length(), MAX);
        boolean timing = FocusTimer.holdsIsland(c); // a running timer's countdown gets the island
        for (int i = 0; i < n; i++) {
            JSONObject it = items.optJSONObject(i);
            if (it == null) continue;
            String taskId = it.optString("taskId"), title = it.optString("title", "Priority task");
            String label = it.optString("label", "Priority");
            String line = (n > 1 ? "Priority " + (i + 1) + " of " + n : "Priority") + " · stays until it's done";
            Notification.Builder b = (Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c))
                .setSmallIcon(R.drawable.ic_stat_dayline)
                .setColor(p.getInt("color", FocusTimer.LIME))
                .setContentTitle(label)
                .setContentText(title)
                .setStyle(new Notification.BigTextStyle().bigText(title + "\n" + line))
                .setSubText(line)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setSortKey("p" + i)
                .setCategory(Notification.CATEGORY_REMINDER)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(openApp(c, "open", 21 + i * 10))
                .setDeleteIntent(PendingIntent.getBroadcast(c, 22 + i * 10, new Intent(c, PriorityTask.class).setAction(ACTION_BACK),
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
                .addAction(new Notification.Action.Builder(null, "Mark done", openApp(c, "done:" + taskId, 23 + i * 10)).build());
            if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_LOW);
            if (Build.VERSION.SDK_INT >= 36 && i == 0 && !timing) {
                // Live Update request, and the one word in the status-bar chip / island
                // (Notification.EXTRA_REQUEST_PROMOTED_ONGOING / setShortCriticalText).
                Bundle extra = new Bundle();
                extra.putBoolean("android.requestPromotedOngoing", true);
                extra.putString("android.shortCriticalText", label);
                b.addExtras(extra);
            }
            if (i == 0 && timing) nm.cancel(ID); // drop its island request for sure, not just on the next update
            nm.notify(ID + i, b.build());
        }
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
        if (!what.startsWith("done:")) return;
        String id = what.substring(5);
        String had = prefs(c).getString("doneTasks", "");
        if (!("," + had + ",").contains("," + id + ",")) prefs(c).edit().putString("doneTasks", had.isEmpty() ? id : had + "," + id).apply();
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        // Swiped away, phone restarted or app updated: put them back.
        show(c);
    }
}
