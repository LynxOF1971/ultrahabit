package app.dayline.tasks;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Paint;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

// "Namaz" (4×2): the next prayer, how long until it, and today's five times along the bottom
// (filled = prayed, white ring = next, amber = missed). Redraws itself around each prayer time.
public class NamazWidget extends BaseWidget {
    static final int TEAL = 0xFF5EEAD4, AMBER = 0xFFF5B97A;

    @Override
    void paint(Context ctx, JSONObject s, String today, Art a) {
        float dp = a.dp, pad = 20 * dp;
        a.card(TEAL, 0.55f, 0);
        if (!signedIn(s)) { a.message("Open UltraHabit to sign in"); return; }
        JSONObject n = s.optJSONObject("namaz");
        if (n == null) {
            a.text("namaz", pad, pad + 12 * dp, 13, Art.MUTED, Art.LIGHT);
            a.text("Set your place", pad, a.h / 2f + 8 * dp, 22, Art.WHITE, Art.LIGHT, -1, a.w - 2 * pad);
            a.text("for prayer times and alerts", pad, a.h / 2f + 28 * dp, 12, Art.MUTED, Art.LIGHT, -1, a.w - 2 * pad);
            return;
        }
        JSONArray times = n.optJSONArray("times");
        if (times == null || times.length() < 5) { a.message("Open UltraHabit"); return; }
        boolean f = fresh(s, today);
        long shift = f ? 0 : dayShift(s.optString("date"), today);
        JSONArray prayed = f ? n.optJSONArray("prayed") : null;
        long now = System.currentTimeMillis();

        int next = -1;
        for (int i = 0; i < 5; i++) if (times.optJSONObject(i).optLong("ms") + shift > now) { next = i; break; }
        String name, at;
        long nextMs;
        if (next >= 0) {
            JSONObject t = times.optJSONObject(next);
            name = t.optString("n");
            at = t.optString("t");
            nextMs = t.optLong("ms") + shift;
        } else {
            name = "Fajr";
            at = n.optString("tomorrowFajrText", times.optJSONObject(0).optString("t")) + " tomorrow";
            nextMs = n.optLong("tomorrowFajr", times.optJSONObject(0).optLong("ms") + 86_400_000L) + shift;
        }

        a.text("namaz · next", pad, pad + 12 * dp, 12.5f, Art.MUTED, Art.LIGHT, -1, a.w * 0.6f);
        float nw = a.text(name, pad, pad + 46 * dp, 30, Art.WHITE, Art.LIGHT);
        a.text(at, pad + nw + 10 * dp, pad + 46 * dp, 14, Art.SOFT, Art.LIGHT, -1, a.w - pad * 2 - nw - 10 * dp);
        a.pill("in " + until(nextMs - now), a.w - pad, pad - 2 * dp, 11.5f, 0xFF042420, TEAL);

        if (a.h < 120 * dp) return;
        float colW = (a.w - 2 * pad) / 5f, dotY = a.h - pad - 30 * dp;
        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG), ring = new Paint(Paint.ANTI_ALIAS_FLAG);
        ring.setStyle(Paint.Style.STROKE);
        ring.setStrokeWidth(1.5f * dp);
        a.line(pad + colW / 2, dotY, a.w - pad - colW / 2, dotY, 0x26FFFFFF, 1.2f, true);
        for (int i = 0; i < 5; i++) {
            JSONObject t = times.optJSONObject(i);
            float cx = pad + colW * i + colW / 2;
            boolean done = prayed != null && prayed.optBoolean(i);
            boolean past = t.optLong("ms") + shift <= now;
            if (done) {
                a.glowDot(cx, dotY, 5, TEAL);
            } else if (i == next) {
                fill.setColor(0xFF0B0D0C);
                a.c.drawCircle(cx, dotY, 6 * dp, fill);
                ring.setColor(0xFFFFFFFF);
                a.c.drawCircle(cx, dotY, 6 * dp, ring);
            } else if (past) {
                fill.setColor(AMBER);
                a.c.drawCircle(cx, dotY, 3.5f * dp, fill);
            } else {
                fill.setColor(0xFF0B0D0C);
                a.c.drawCircle(cx, dotY, 4.5f * dp, fill);
                ring.setColor(0x66FFFFFF);
                a.c.drawCircle(cx, dotY, 4.5f * dp, ring);
            }
            String label = t.optString("n");
            if (label.startsWith("Jumu")) label = "Jumu'ah";
            a.text(label, cx, a.h - pad - 9 * dp, 10, i == next ? Art.WHITE : Art.MUTED, Art.MEDIUM, 0, colW);
            a.text(t.optString("t").replace(" AM", "").replace(" PM", ""), cx, a.h - pad + 4 * dp, 9.5f, Art.FAINT, Art.LIGHT, 0, colW);
        }
    }

    static String until(long ms) {
        long m = Math.max(0, ms) / 60_000L, h = m / 60;
        return h > 0 ? h + "h " + (m % 60) + "m" : Math.max(1, m) + "m";
    }

    static long dayShift(String from, String to) {
        try {
            SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            Date a = f.parse(from), b = f.parse(to);
            return Math.round((b.getTime() - a.getTime()) / 86_400_000.0) * 86_400_000L;
        } catch (Exception e) {
            return 0;
        }
    }

    @Override
    RemoteViews drawFor(Context ctx, AppWidgetManager manager, int id, JSONObject s, String today) {
        scheduleRefresh(ctx, s);
        return super.drawFor(ctx, manager, id, s, today);
    }

    // Redraw at the next prayer time, or in 10 minutes for the "in 1h 20m" countdown.
    static void scheduleRefresh(Context ctx, JSONObject s) {
        try {
            long now = System.currentTimeMillis(), at = now + 10 * 60_000L;
            JSONObject n = s == null ? null : s.optJSONObject("namaz");
            JSONArray times = n == null ? null : n.optJSONArray("times");
            if (times != null) {
                for (int i = 0; i < times.length(); i++) {
                    long ms = times.optJSONObject(i).optLong("ms");
                    if (ms > now) { at = Math.min(at, ms + 1000); break; }
                }
            }
            AppWidgetManager m = AppWidgetManager.getInstance(ctx);
            int[] ids = m.getAppWidgetIds(new ComponentName(ctx, NamazWidget.class));
            if (ids.length == 0) return;
            Intent i = new Intent(ctx, NamazWidget.class).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
            i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
            PendingIntent pi = PendingIntent.getBroadcast(ctx, 40, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            ctx.getSystemService(AlarmManager.class).set(AlarmManager.RTC, at, pi);
        } catch (Exception ignored) {}
    }

    @Override
    String describe(JSONObject s, String today) {
        return "UltraHabit namaz times";
    }

    @Override
    String opens() { return "namaz"; }
}
