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

    // The screen a widget tap asked for ("notes", "note-new", …), once.  opened() → { route }
    @PluginMethod
    public void opened(PluginCall call) {
        android.content.SharedPreferences p = getContext().getSharedPreferences(BaseWidget.PREFS, Context.MODE_PRIVATE);
        String r = p.getString(MainActivity.OPEN_ROUTE, null);
        if (r != null) p.edit().remove(MainActivity.OPEN_ROUTE).apply();
        com.getcapacitor.JSObject out = new com.getcapacitor.JSObject();
        out.put("route", r);
        call.resolve(out);
    }
}
