package app.dayline.tasks;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Used by www/js/reels.js (Settings → Reels counter).
//   status() → { enabled, on, count, limit, leave }   enabled: switched on in Android's settings
//   set({ on, limit, leave, breakMin, endBreak })   leave: at the limit, close reels for breakMin minutes
//   openSettings()  Android's accessibility settings, where the user turns the counter on
//   openAppInfo()   UltraHabit's App info (Android 13+ needs "Allow restricted settings" there first)
//   phone()  → what Android lets UltraHabit do: { notifications, exactAlarms, battery, overlay,
//              reels, restricted, canWriteSecure, android }   (restricted: true / false / null = unknown)
//   turnOn() → { done }  switches the reels counter on by itself when it may (WRITE_SECURE_SETTINGS)
//   fix({ what })  opens the screen or dialog for: notifications | exactAlarms | battery | overlay
@CapacitorPlugin(name = "Reels")
public class ReelsPlugin extends Plugin {
    @PluginMethod
    public void status(PluginCall call) {
        Context c = getContext();
        SharedPreferences p = ReelsWatch.prefs(c);
        JSObject r = new JSObject();
        r.put("enabled", ReelsWatch.enabled(c));
        r.put("on", p.getBoolean("on", true));
        r.put("count", ReelsWatch.count(c));
        r.put("limit", p.getInt("limit", 10));
        r.put("leave", p.getBoolean("leave", false));
        r.put("breakMin", p.getInt("breakMin", 5));
        r.put("breakUntil", ReelsWatch.breakUntil(c));
        call.resolve(r);
    }

    @PluginMethod
    public void set(PluginCall call) {
        SharedPreferences.Editor e = ReelsWatch.prefs(getContext()).edit();
        if (call.getData().has("on")) e.putBoolean("on", Boolean.TRUE.equals(call.getBoolean("on")));
        if (call.getData().has("limit")) e.putInt("limit", Math.max(1, Math.min(200, call.getInt("limit", 10))));
        if (call.getData().has("leave")) e.putBoolean("leave", Boolean.TRUE.equals(call.getBoolean("leave")));
        if (call.getData().has("breakMin")) e.putInt("breakMin", Math.max(1, Math.min(60, call.getInt("breakMin", 5))));
        if (call.getData().has("endBreak")) e.putLong("breakUntil", 0);
        e.apply();
        call.resolve();
    }

    @PluginMethod
    public void phone(PluginCall call) {
        Context c = getContext();
        JSObject r = new JSObject();
        r.put("notifications", c.getSystemService(android.app.NotificationManager.class).areNotificationsEnabled());
        r.put("exactAlarms", Build.VERSION.SDK_INT < 31 || c.getSystemService(android.app.AlarmManager.class).canScheduleExactAlarms());
        r.put("battery", c.getSystemService(android.os.PowerManager.class).isIgnoringBatteryOptimizations(c.getPackageName()));
        r.put("overlay", Settings.canDrawOverlays(c));
        r.put("reels", ReelsWatch.enabled(c));
        r.put("canWriteSecure", c.checkSelfPermission("android.permission.WRITE_SECURE_SETTINGS") == android.content.pm.PackageManager.PERMISSION_GRANTED);
        r.put("android", Build.VERSION.SDK_INT);
        Boolean restricted = null;
        if (Build.VERSION.SDK_INT >= 33) {
            try {
                android.app.AppOpsManager ops = c.getSystemService(android.app.AppOpsManager.class);
                int mode = ops.unsafeCheckOpNoThrow("android:access_restricted_settings", android.os.Process.myUid(), c.getPackageName());
                restricted = mode == android.app.AppOpsManager.MODE_IGNORED || mode == android.app.AppOpsManager.MODE_ERRORED;
            } catch (Exception ignored) {
                // this phone doesn't say
            }
        } else restricted = false;
        r.put("restricted", restricted);
        call.resolve(r);
    }

    @PluginMethod
    public void turnOn(PluginCall call) {
        JSObject r = new JSObject();
        r.put("done", ReelsWatch.enableSelf(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void fix(PluginCall call) {
        Context c = getContext();
        String what = call.getString("what", "");
        String pkg = "package:" + c.getPackageName();
        Intent i;
        switch (what) {
            case "notifications":
                i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, c.getPackageName());
                break;
            case "exactAlarms":
                i = Build.VERSION.SDK_INT >= 31 ? new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse(pkg)) : null;
                break;
            case "battery":
                // Android's own "Let app always run in background?" dialog: one tap on Allow
                i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse(pkg));
                break;
            case "overlay":
                i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse(pkg));
                break;
            default:
                i = null;
        }
        if (i == null) i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse(pkg));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            c.startActivity(i);
        } catch (Exception e) {
            // some phones don't have that screen: App info instead
            c.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse(pkg)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        }
        call.resolve();
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void openAppInfo(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }
}
