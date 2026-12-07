package app.dayline.tasks;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Used by www/js/reels.js (Settings → Reels counter).
//   status() → { enabled, on, count, limit, leave }   enabled: switched on in Android's settings
//   set({ on, limit, leave })
//   openSettings()  Android's accessibility settings, where the user turns the counter on
//   openAppInfo()   UltraHabit's App info (Android 13+ needs "Allow restricted settings" there first)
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
        call.resolve(r);
    }

    @PluginMethod
    public void set(PluginCall call) {
        SharedPreferences.Editor e = ReelsWatch.prefs(getContext()).edit();
        if (call.getData().has("on")) e.putBoolean("on", Boolean.TRUE.equals(call.getBoolean("on")));
        if (call.getData().has("limit")) e.putInt("limit", Math.max(1, Math.min(200, call.getInt("limit", 10))));
        if (call.getData().has("leave")) e.putBoolean("leave", Boolean.TRUE.equals(call.getBoolean("leave")));
        e.apply();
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
