package app.dayline.tasks;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.graphics.Paint;
import android.graphics.RectF;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;

// "Pomodoro" (4×2): a ring with a live clock, the phase and rounds, and two buttons that work
// without opening the app: Start / Pause / Resume, and Skip (or Stop).
// The glowing card and the ring are painted (Art); the clock is Android's own Chronometer,
// so it ticks every second by itself. The ring is repainted every 15 s by TimerService.
public class PomodoroWidget extends BaseWidget {
    @Override
    void paint(Context ctx, JSONObject s, String today, Art a) {
        a.card(Art.ACCENT, 0.5f, 0);
    }

    @Override
    String describe(JSONObject s, String today) {
        return "UltraHabit Pomodoro";
    }

    @Override
    RemoteViews drawFor(Context ctx, AppWidgetManager manager, int id, JSONObject summary, String today) {
        SharedPreferences t = FocusTimer.prefs(ctx);
        String taskId = t.getString("taskId", null);
        boolean mine = Pomodoro.ID.equals(taskId), other = taskId != null && !mine;
        boolean paused = mine && t.getBoolean("paused", false);
        boolean finished = mine && t.getBoolean("finished", false);
        boolean running = mine && !paused && !finished;
        JSONObject ps = Pomodoro.load(ctx);
        String phase = ps.optString("phase", "focus");
        boolean onBreak = mine && !"focus".equals(phase);
        int accent = Art.ACCENT, color = onBreak ? FocusTimer.BREAK : accent;

        long left = mine ? FocusTimer.left(ctx) : Pomodoro.FOCUS;
        long total = mine ? Math.max(1, t.getLong("duration", left)) : Pomodoro.FOCUS;
        float frac = mine ? 1f - (float) left / total : 0f;

        int wDp = 300, hDp = 150;
        if (manager != null) {
            Bundle o = manager.getAppWidgetOptions(id);
            wDp = Math.max(1, o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, wDp));
            hDp = Math.max(1, o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, hDp));
        }
        float density = ctx.getResources().getDisplayMetrics().density;
        float scale = Math.min(density, 1000f / Math.max(wDp, hDp));

        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_pomo);
        // background glow
        Art bg = new Art(Math.round(wDp * scale), Math.round(hDp * scale), scale);
        bg.card(color, running ? 0.55f : 0.3f, 0);
        v.setImageViewBitmap(R.id.canvas, bg.bmp);
        v.setInt(R.id.widget_root, "setBackgroundResource", 0);

        // ring
        int ringPx = Math.round(Math.min(hDp - 28, wDp * 0.42f) * scale);
        Art r = new Art(Math.max(40, ringPx), Math.max(40, ringPx), scale);
        float stroke = 7 * scale, rad = r.w / 2f - stroke;
        Paint track = new Paint(Paint.ANTI_ALIAS_FLAG);
        track.setStyle(Paint.Style.STROKE);
        track.setStrokeWidth(stroke);
        track.setColor(0x1FFFFFFF);
        r.c.drawCircle(r.w / 2f, r.h / 2f, rad, track);
        if (frac > 0.002f) {
            Paint arc = new Paint(Paint.ANTI_ALIAS_FLAG);
            arc.setStyle(Paint.Style.STROKE);
            arc.setStrokeWidth(stroke);
            arc.setStrokeCap(Paint.Cap.ROUND);
            arc.setColor(paused ? 0xFF9FB3A8 : color);
            RectF box = new RectF(r.w / 2f - rad, r.h / 2f - rad, r.w / 2f + rad, r.h / 2f + rad);
            r.c.drawArc(box, -90, 360f * frac, false, arc);
        }
        v.setImageViewBitmap(R.id.ring, r.bmp);

        // clock
        if (running) {
            v.setViewVisibility(R.id.clock, View.VISIBLE);
            v.setViewVisibility(R.id.clock_idle, View.GONE);
            v.setChronometer(R.id.clock, SystemClock.elapsedRealtime() + left, null, true);
            if (Build.VERSION.SDK_INT >= 24) v.setChronometerCountDown(R.id.clock, true);
        } else {
            v.setViewVisibility(R.id.clock, View.GONE);
            v.setViewVisibility(R.id.clock_idle, View.VISIBLE);
            v.setTextViewText(R.id.clock_idle, finished ? "0:00" : FocusTimer.clock(left));
        }

        // texts
        int round = Math.max(1, ps.optInt("round", 1)), focused = Pomodoro.focusedToday(ctx);
        String phaseText = other ? "TIMER RUNNING"
            : !mine ? "POMODORO"
            : finished ? ("focus".equals(phase) ? "FOCUS DONE" : "BREAK OVER")
            : paused ? "PAUSED"
            : "focus".equals(phase) ? "FOCUS " + round + "/" + Pomodoro.ROUNDS
            : "long".equals(phase) ? "LONG BREAK" : "BREAK";
        v.setTextViewText(R.id.phase, phaseText);
        v.setTextColor(R.id.phase, Art.alpha(onBreak ? FocusTimer.BREAK : accent, 0.95f));
        v.setTextViewText(R.id.subject, other ? t.getString("title", "Focus") : onBreak && !finished ? "Stand up, drink water" : ps.optString("subject", "Study"));
        StringBuilder dots = new StringBuilder();
        int lit = mine ? ("focus".equals(phase) && !finished ? round - 1 : round) : 0;
        for (int i = 0; i < Pomodoro.ROUNDS; i++) dots.append(i < lit ? "●" : "○").append(i < Pomodoro.ROUNDS - 1 ? "  " : "");
        dots.append("   ").append(focused).append(" today");
        v.setTextViewText(R.id.rounds, dots.toString());

        // buttons
        String main = other ? "Open" : !mine ? "Start focus" : finished ? ("focus".equals(phase) ? "Start break" : "Start focus") : paused ? "Resume" : "Pause";
        v.setTextViewText(R.id.btn_main, main);
        if (Build.VERSION.SDK_INT >= 31) {
            v.setColorStateList(R.id.btn_main, "setBackgroundTintList", ColorStateList.valueOf(color));
        }
        v.setTextColor(R.id.btn_main, darkOn(color) ? 0xFF0D1A00 : 0xFFFFFFFF);
        PendingIntent mainPi = other ? FocusTimer.openApp(ctx, "open", 20) : FocusTimer.broadcast(ctx, FocusTimer.ACTION_POMO_MAIN, 21);
        v.setOnClickPendingIntent(R.id.btn_main, mainPi);
        if (mine) {
            v.setViewVisibility(R.id.btn_skip, View.VISIBLE);
            v.setTextViewText(R.id.btn_skip, finished ? "Stop" : "Skip");
            v.setOnClickPendingIntent(R.id.btn_skip, FocusTimer.broadcast(ctx, finished ? FocusTimer.ACTION_STOP : FocusTimer.ACTION_POMO_NEXT, finished ? 22 : 23));
        } else {
            v.setViewVisibility(R.id.btn_skip, View.GONE);
        }
        v.setOnClickPendingIntent(R.id.widget_root, FocusTimer.openApp(ctx, "open", 24));
        v.setContentDescription(R.id.widget_root, "Pomodoro: " + phaseText.toLowerCase() + ", " + FocusTimer.clock(left) + " left");
        return v;
    }

    // Dark text on light colours (lime, white), white text on dark ones.
    static boolean darkOn(int color) {
        double l = 0.299 * ((color >> 16) & 0xFF) + 0.587 * ((color >> 8) & 0xFF) + 0.114 * (color & 0xFF);
        return l > 150;
    }

    static void refresh(Context ctx) {
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(ctx);
            int[] ids = m.getAppWidgetIds(new ComponentName(ctx, PomodoroWidget.class));
            if (ids.length == 0) return;
            load(ctx); // theme colour
            PomodoroWidget w = new PomodoroWidget();
            for (int id : ids) m.updateAppWidget(id, w.drawFor(ctx, m, id, null, today()));
        } catch (Exception ignored) {}
    }
}
