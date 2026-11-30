package app.dayline.tasks;

import android.content.Context;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Called from the web app (js/widget.js) whenever today's tasks change.
// Saves a small summary on the phone and redraws every Dayline widget.
@CapacitorPlugin(name = "DaylineWidget")
public class WidgetPlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        String data = call.getString("data");
        if (data == null) {
            call.reject("Missing data");
            return;
        }
        Context ctx = getContext();
        ctx.getSharedPreferences(BaseWidget.PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(BaseWidget.KEY, data)
            .apply();
        BaseWidget.refreshAll(ctx);
        call.resolve();
    }
}
