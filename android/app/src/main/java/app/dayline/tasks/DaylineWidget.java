package app.dayline.tasks;

import android.content.Context;
import android.graphics.Paint;
import android.graphics.RectF;
import java.util.Calendar;
import org.json.JSONArray;
import org.json.JSONObject;

// "Tasks" (4×2): how many tasks are left today in big type, a small ring of what's done,
// and the next tasks as clean rows. From 8 pm, with tasks still open, it turns orange
// and counts the hours to midnight (when they slip into Past).
public class DaylineWidget extends BaseWidget {
    @Override
    void paint(Context ctx, JSONObject s, String today, Art a) {
        float dp = a.dp, pad = 20 * dp;
        boolean f = fresh(s, today);
        int done = f ? s.optInt("done", 0) : 0, total = f ? s.optInt("total", 0) : 0, points = f ? s.optInt("points", 0) : 0;
        int left = Math.max(0, total - done);
        int hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        boolean urgent = f && left > 0 && hour >= 20;
        int color = urgent ? Art.ORANGE : Art.ACCENT;
        a.card(color, urgent ? 0.5f : 0.22f, 0);
        if (!signedIn(s)) { a.message("Open UltraHabit to sign in"); return; }

        float tw = a.w - 2 * pad;
        if (!f || total == 0 || left == 0) {
            // nothing to list: one calm message
            boolean allDone = f && total > 0;
            if (allDone) {
                float cx = pad + 16 * dp, cy = pad + 18 * dp;
                a.glowDot(cx, cy, 14, color);
                Paint tick = new Paint(Paint.ANTI_ALIAS_FLAG);
                tick.setStyle(Paint.Style.STROKE);
                tick.setStrokeWidth(2.6f * dp);
                tick.setStrokeCap(Paint.Cap.ROUND);
                tick.setStrokeJoin(Paint.Join.ROUND);
                tick.setColor(0xFF0B0F0D);
                android.graphics.Path t = new android.graphics.Path();
                t.moveTo(cx - 6 * dp, cy);
                t.lineTo(cx - 1.5f * dp, cy + 4.5f * dp);
                t.lineTo(cx + 6.5f * dp, cy - 4.5f * dp);
                a.c.drawPath(t, tick);
            }
            a.text(allDone ? "All done" : f ? "Nothing planned" : "New day", pad, a.h - pad - 26 * dp, 28, Art.WHITE, Art.BOLD, -1, tw);
            a.text(allDone ? total + " tasks · " + (points > 0 ? "+" : "") + points + " pts today" : "Tap to write today's tasks",
                pad, a.h - pad - 4 * dp, 13, Art.MUTED, Art.LIGHT, -1, tw);
            return;
        }

        // big count
        float base = pad + 38 * dp;
        float nw = a.text(String.valueOf(left), pad - 2 * dp, base, 46, color, Art.BOLD);
        a.text(left == 1 ? "task left" : "tasks left", pad + nw + 10 * dp, base - 17 * dp, 14, Art.WHITE, Art.MEDIUM);
        String sub = urgent ? (24 - hour) + "h to midnight" : done + " of " + total + " done";
        a.text(sub, pad + nw + 10 * dp, base - 1 * dp, 11.5f, urgent ? color : Art.MUTED, Art.LIGHT);

        // progress ring, top right
        float r = 13 * dp, rcx = a.w - pad - r, rcy = pad + 22 * dp;
        Paint ring = new Paint(Paint.ANTI_ALIAS_FLAG);
        ring.setStyle(Paint.Style.STROKE);
        ring.setStrokeWidth(3.2f * dp);
        ring.setColor(0x1FFFFFFF);
        a.c.drawCircle(rcx, rcy, r, ring);
        if (done > 0) {
            ring.setColor(color);
            ring.setStrokeCap(Paint.Cap.ROUND);
            a.c.drawArc(new RectF(rcx - r, rcy - r, rcx + r, rcy + r), -90, 360f * done / total, false, ring);
        }

        // the next tasks
        JSONArray tasks = s.optJSONArray("tasks");
        float rowH = 22 * dp, y = base + 30 * dp;
        int rows = Math.max(1, (int) ((a.h - pad + 4 * dp - y) / rowH) + 1);
        Paint dot = new Paint(Paint.ANTI_ALIAS_FLAG);
        dot.setStyle(Paint.Style.STROKE);
        dot.setStrokeWidth(1.6f * dp);
        int n = tasks == null ? 0 : tasks.length(), shown = 0;
        for (int i = 0; i < n && shown < rows; i++, shown++) {
            float ry = y + shown * rowH;
            boolean last = shown == rows - 1 && left > shown + 1;
            dot.setColor(i == 0 ? color : 0x66FFFFFF);
            a.c.drawCircle(pad + 6 * dp, ry - 4.5f * dp, 5.5f * dp, dot);
            String more = last ? "  +" + (left - shown - 1) : "";
            float mw = last ? a.measure(more, 11, Art.LIGHT) : 0;
            float t = a.text(tasks.optString(i), pad + 20 * dp, ry, i == 0 ? 14.5f : 13.5f, i == 0 ? Art.WHITE : Art.SOFT,
                i == 0 ? Art.MEDIUM : Art.LIGHT, -1, tw - 20 * dp - mw);
            if (last) a.text(more, pad + 20 * dp + t, ry, 11, Art.FAINT, Art.LIGHT);
        }
    }

    @Override
    String describe(JSONObject s, String today) {
        if (!signedIn(s)) return "UltraHabit: open the app to sign in";
        boolean f = fresh(s, today);
        int left = f ? Math.max(0, s.optInt("total", 0) - s.optInt("done", 0)) : 0;
        return "UltraHabit: " + left + " tasks left today";
    }

    @Override
    String opens() { return "today"; }
}
