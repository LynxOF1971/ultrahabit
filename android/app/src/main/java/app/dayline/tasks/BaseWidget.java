package app.dayline.tasks;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import org.json.JSONObject;

// Shared plumbing for every Dayline home-screen widget.
// The app saves one JSON summary (WidgetPlugin). Each widget paints its own glowing
// glass tile (see Art) at the size it has on the home screen, and shows it as a picture.
// Android also redraws every 30 minutes, so after midnight they switch to the new day.
public abstract class BaseWidget extends AppWidgetProvider {
    static final String PREFS = "dayline_widget";
    static final String KEY = "summary";

    // Widgets refreshed whenever the app saves new data.
    @SuppressWarnings("unchecked")
    static final Class<? extends BaseWidget>[] ALL = new Class[] {
        DaylineWidget.class, NotesWidget.class, GymWidget.class, RoadmapWidget.class, PomodoroWidget.class, NamazWidget.class,
    };

    // Paint this widget's tile into `a`.
    abstract void paint(Context ctx, JSONObject s, String today, Art a);

    // Read out by screen readers.
    abstract String describe(JSONObject s, String today);

    // Size in dp when Android doesn't say.
    int defaultWidth() { return 300; }
    int defaultHeight() { return 150; }

    // The app screen a tap opens ("notes", "gym", …), or null for the app as it was.
    String opens() { return null; }

    // The layout holding the painted picture (a widget may add tap areas on top).
    int layout() { return R.layout.widget_canvas; }

    // Extra tap areas for layouts that have them.
    void extras(Context ctx, RemoteViews v) {}

    // What a tap does: open the app, on this widget's screen.
    PendingIntent tapAction(Context ctx) {
        return openIntent(ctx, opens());
    }

    // Opens UltraHabit; js/widget.js reads `route` and goes to that screen.
    static PendingIntent openIntent(Context ctx, String route) {
        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (route != null) open.putExtra(MainActivity.OPEN_ROUTE, route);
        int code = route == null ? 0 : 100 + Math.abs(route.hashCode() % 1000);
        return PendingIntent.getActivity(ctx, code, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    RemoteViews drawFor(Context ctx, AppWidgetManager manager, int id, JSONObject s, String today) {
        int wDp = 0, hDp = 0;
        if (manager != null) {
            Bundle o = manager.getAppWidgetOptions(id);
            wDp = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
            hDp = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        }
        if (wDp <= 0) wDp = defaultWidth();
        if (hDp <= 0) hDp = defaultHeight();
        float density = ctx.getResources().getDisplayMetrics().density;
        // keep the picture a sensible size for the home screen's memory limit
        float scale = Math.min(density, 1200f / Math.max(wDp, hDp));
        Art a = new Art(Math.round(wDp * scale), Math.round(hDp * scale), scale);
        try {
            paint(ctx, s, today, a);
        } catch (Exception e) {
            a.card(Art.ACCENT, 0.4f, 0);
            a.message("Open UltraHabit");
        }
        RemoteViews v = new RemoteViews(ctx.getPackageName(), layout());
        v.setImageViewBitmap(R.id.canvas, a.bmp);
        v.setContentDescription(R.id.canvas, describe(s, today));
        v.setOnClickPendingIntent(R.id.widget_root, tapAction(ctx));
        extras(ctx, v);
        return v;
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager manager, int[] ids) {
        JSONObject s = load(ctx);
        String today = today();
        for (int id : ids) manager.updateAppWidget(id, drawFor(ctx, manager, id, s, today));
    }

    @Override
    public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager manager, int id, Bundle options) {
        manager.updateAppWidget(id, drawFor(ctx, manager, id, load(ctx), today()));
    }

    static void refreshAll(Context ctx) {
        AppWidgetManager manager = AppWidgetManager.getInstance(ctx);
        JSONObject s = load(ctx);
        String today = today();
        for (Class<? extends BaseWidget> c : ALL) {
            int[] ids = manager.getAppWidgetIds(new ComponentName(ctx, c));
            if (ids.length == 0) continue;
            try {
                BaseWidget w = c.getDeclaredConstructor().newInstance();
                for (int id : ids) manager.updateAppWidget(id, w.drawFor(ctx, manager, id, s, today));
            } catch (Exception ignored) {}
        }
    }

    static JSONObject load(Context ctx) {
        try {
            String raw = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null);
            JSONObject s = raw == null ? null : new JSONObject(raw);
            Art.ACCENT = Art.parse(s == null ? null : s.optString("accent", null), Art.PEARL);
            Art.corners(ctx);
            return s;
        } catch (Exception e) {
            return null;
        }
    }

    static boolean signedIn(JSONObject s) {
        return s != null && s.optBoolean("signedIn", false);
    }

    // True when the saved numbers belong to today (not to an earlier day).
    static boolean fresh(JSONObject s, String today) {
        return s != null && today.equals(s.optString("date"));
    }

    static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    static String tomorrow() {
        Calendar c = Calendar.getInstance();
        c.add(Calendar.DAY_OF_YEAR, 1);
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(c.getTime());
    }

    // "Tomorrow", or "Fri 5".
    static String dayLabel(String iso) {
        if (iso.equals(tomorrow())) return "Tomorrow";
        try {
            Date d = new SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(iso);
            return new SimpleDateFormat("EEE d", Locale.getDefault()).format(d);
        } catch (Exception e) {
            return iso;
        }
    }
}
