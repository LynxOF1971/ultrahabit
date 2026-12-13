package app.dayline.tasks;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.service.notification.StatusBarNotification;
import android.content.SharedPreferences;
import android.graphics.Rect;
import android.os.Build;
import android.view.DisplayCutout;
import android.view.WindowInsets;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Used by www/js/timer.js.
//   start({ taskId, title, endAt })  → live countdown notification + "Time's up" alarm
//   stop()                           → removes them
//   status()                         → { running, taskId, endAt, finished, action, actionTask }
//                                      action: a notification button pressed since last time
//                                      ("done" or "stop"); it's cleared once read.
@CapacitorPlugin(name = "FocusTimer")
public class FocusTimerPlugin extends Plugin {

    @PluginMethod
    public void start(PluginCall call) {
        String taskId = call.getString("taskId");
        String title = call.getString("title", "Focus");
        // A time in milliseconds arrives as a whole number (Long), which getDouble ignores,
        // so read it as any number.
        Object raw = call.getData().opt("endAt");
        Long endAt = raw instanceof Number ? ((Number) raw).longValue() : null;
        if (endAt == null && Boolean.TRUE.equals(call.getBoolean("paused", false))) endAt = 0L;
        if (taskId == null || endAt == null) {
            call.reject("Missing taskId or endAt");
            return;
        }
        try {
            int color = Art.parse(call.getString("color"), FocusTimer.LIME);
            Object d = call.getData().opt("duration");
            long duration = d instanceof Number ? ((Number) d).longValue() : 0;
            String pomo = call.getString("pomo");
            if (pomo != null) Pomodoro.save(getContext(), pomo);
            if (Boolean.TRUE.equals(call.getBoolean("paused", false))) {
                Object l = call.getData().opt("left");
                FocusTimer.startPaused(getContext(), taskId, title, l instanceof Number ? ((Number) l).longValue() : 0, duration, color);
            } else {
                FocusTimer.start(getContext(), taskId, title, endAt, duration, color);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    // Where the selfie camera hole is, in CSS pixels from the top-left of the screen,
    // so the in-app island can sit around it. { found: false } on phones without one.
    @PluginMethod
    public void cutout(PluginCall call) {
        // Views are measured on the screen's own thread.
        getActivity().runOnUiThread(() -> call.resolve(measureCutout()));
    }

    private JSObject measureCutout() {
        JSObject r = new JSObject();
        r.put("found", false);
        try {
            if (Build.VERSION.SDK_INT >= 28) {
                WindowInsets insets = getActivity().getWindow().getDecorView().getRootWindowInsets();
                DisplayCutout dc = insets == null ? null : insets.getDisplayCutout();
                float d = getContext().getResources().getDisplayMetrics().density;
                // Where the app's page starts on screen. If Android keeps it below the status
                // bar, the page can't reach the camera, so the island stays where it is.
                int[] at = new int[2];
                getBridge().getWebView().getLocationOnScreen(at);
                if (dc != null) {
                    for (Rect b : dc.getBoundingRects()) {
                        if (b.top > 80 * d || b.width() > 200 * d) continue; // a hole or notch near the top (some phones report it a bit below the edge)
                        r.put("holeTop", b.top / d);
                        r.put("pageTop", at[1] / d);
                        if (at[1] > b.top) break;
                        r.put("found", true);
                        r.put("x", ((b.left + b.right) / 2f - at[0]) / d);
                        r.put("y", ((b.top + b.bottom) / 2f - at[1]) / d);
                        r.put("w", b.width() / d);
                        r.put("h", b.height() / d);
                        break;
                    }
                }
            }
        } catch (Exception ignored) {}
        return r;
    }

    // "Display over other apps": needed for the island outside the app.
    @PluginMethod
    public void overlayStatus(PluginCall call) {
        JSObject r = new JSObject();
        r.put("allowed", Build.VERSION.SDK_INT < 23 || android.provider.Settings.canDrawOverlays(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void openOverlaySettings(PluginCall call) {
        Intent i = new Intent(android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            android.net.Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    // Why the timer might not show outside the app. Everything the app's timer check needs.
    @PluginMethod
    public void health(PluginCall call) {
        Context c = getContext();
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        JSObject r = new JSObject();
        boolean on = Build.VERSION.SDK_INT < 24 || nm.areNotificationsEnabled();
        boolean channel = true;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = nm.getNotificationChannel(FocusTimer.CH_LIVE);
            channel = ch == null || ch.getImportance() != NotificationManager.IMPORTANCE_NONE;
        }
        boolean shown = false;
        if (Build.VERSION.SDK_INT >= 23) {
            for (StatusBarNotification n : nm.getActiveNotifications()) if (n.getId() == FocusTimer.ID_LIVE) shown = true;
        }
        r.put("notifications", on);
        r.put("channel", channel);
        r.put("service", TimerService.running);
        r.put("shown", shown);
        r.put("overlay", Build.VERSION.SDK_INT < 23 || android.provider.Settings.canDrawOverlays(c));
        r.put("running", FocusTimer.prefs(c).getString("taskId", null) != null);
        r.put("error", FocusTimer.prefs(c).getString("error", null));
        r.put("android", Build.VERSION.RELEASE);
        r.put("phone", Build.MANUFACTURER + " " + Build.MODEL);
        call.resolve(r);
    }

    // Android's notification settings for UltraHabit.
    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        Intent i;
        if (Build.VERSION.SDK_INT >= 26) {
            i = new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            i.putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        } else {
            i = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:" + getContext().getPackageName()));
        }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    // ── Priority tasks (PriorityTask.java), used by www/js/priority.js ──
    //   prioritySet({ items: [{ taskId, title, label }], color })  empty items clears them
    //   priorityStatus() → { doneTasks: [taskId…] }  "Mark done" pressed in a notification
    @PluginMethod
    public void prioritySet(PluginCall call) {
        org.json.JSONArray items = new org.json.JSONArray();
        try {
            com.getcapacitor.JSArray a = call.getArray("items");
            if (a != null) items = new org.json.JSONArray(a.toString());
            else if (call.getString("taskId") != null) // older screens: one task
                items.put(new org.json.JSONObject().put("taskId", call.getString("taskId")).put("title", call.getString("title", "Priority task")).put("label", "Priority"));
        } catch (Exception ignored) {}
        PriorityTask.set(getContext(), items, Art.parse(call.getString("color"), FocusTimer.LIME));
        call.resolve();
    }

    @PluginMethod
    public void priorityStatus(PluginCall call) {
        SharedPreferences p = PriorityTask.prefs(getContext());
        JSObject r = new JSObject();
        com.getcapacitor.JSArray done = new com.getcapacitor.JSArray();
        for (String id : p.getString("doneTasks", "").split(",")) if (!id.isEmpty()) done.put(id);
        r.put("doneTasks", done);
        p.edit().remove("doneTasks").remove("action").remove("actionTask").apply();
        call.resolve(r);
    }

    // Flip clock (www/js/flipclock.js): keepAwake({ on: true }) keeps the screen on and
    // hides the status and navigation bars (a swipe shows them for a moment); on: false undoes it.
    @PluginMethod
    public void keepAwake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", true));
        getActivity().runOnUiThread(() -> {
            android.view.Window w = getActivity().getWindow();
            androidx.core.view.WindowInsetsControllerCompat c = androidx.core.view.WindowCompat.getInsetsController(w, w.getDecorView());
            if (on) {
                w.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                c.setSystemBarsBehavior(androidx.core.view.WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(androidx.core.view.WindowInsetsCompat.Type.systemBars());
            } else {
                w.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                c.show(androidx.core.view.WindowInsetsCompat.Type.systemBars());
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        FocusTimer.stop(getContext());
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        SharedPreferences p = FocusTimer.prefs(getContext());
        JSObject r = new JSObject();
        String taskId = p.getString("taskId", null);
        r.put("running", taskId != null);
        r.put("taskId", taskId);
        r.put("endAt", p.getLong("endAt", 0));
        r.put("finished", p.getBoolean("finished", false));
        r.put("action", p.getString("action", null));
        r.put("actionTask", p.getString("actionTask", null));
        // The whole timer, so the app can copy changes made from the notification or widget.
        r.put("title", p.getString("title", null));
        r.put("duration", p.getLong("duration", 0));
        r.put("paused", FocusTimer.paused(getContext()));
        r.put("left", FocusTimer.left(getContext()));
        r.put("stamp", p.getLong("stamp", 0));
        r.put("pomo", Pomodoro.load(getContext()).toString());
        p.edit().remove("action").remove("actionTask").apply();
        call.resolve(r);
    }
}
