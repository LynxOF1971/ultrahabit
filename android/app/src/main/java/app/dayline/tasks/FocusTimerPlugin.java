package app.dayline.tasks;

import android.content.SharedPreferences;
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
        Double endAt = call.getDouble("endAt");
        if (taskId == null || endAt == null) {
            call.reject("Missing taskId or endAt");
            return;
        }
        try {
            int color = Art.parse(call.getString("color"), FocusTimer.LIME);
            FocusTimer.start(getContext(), taskId, title, endAt.longValue(), color);
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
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
        p.edit().remove("action").remove("actionTask").apply();
        call.resolve(r);
    }
}
