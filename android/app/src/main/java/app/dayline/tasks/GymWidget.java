package app.dayline.tasks;

import android.content.Context;
import android.graphics.Paint;
import android.graphics.RectF;
import org.json.JSONArray;
import org.json.JSONObject;

// "Gym" (4×2): today's workout from your plan, and the week as seven capsules
// (filled = done, outlined = workout day, dot = rest, white ring = today).
public class GymWidget extends BaseWidget {
    static final int PINK = 0xFFFF9ED2;

    @Override
    void paint(Context ctx, JSONObject s, String today, Art a) {
        float dp = a.dp, pad = 20 * dp;
        a.card(PINK, 0.6f, 0);
        if (!signedIn(s)) { a.message("Open UltraHabit to sign in"); return; }
        JSONObject g = s.optJSONObject("gym");
        if (g == null) {
            a.text("gym plan", pad, pad + 12 * dp, 13, Art.MUTED, Art.LIGHT);
            a.text("Pick a goal", pad, a.h / 2f + 8 * dp, 24, Art.WHITE, Art.LIGHT, -1, a.w - 2 * pad);
            a.text("Muscle gain, fat loss or cardio", pad, a.h / 2f + 28 * dp, 12, Art.MUTED, Art.LIGHT, -1, a.w - 2 * pad);
            return;
        }
        boolean f = fresh(s, today);
        a.text("gym · " + g.optString("goal").toLowerCase(), pad, pad + 12 * dp, 13, Art.MUTED, Art.LIGHT, -1, a.w * 0.6f);
        JSONObject w = f ? g.optJSONObject("today") : null;
        float tx = pad, tw = a.w - 2 * pad;
        if (w == null) {
            a.text(f ? "Rest day" : "Open to update", tx, pad + 46 * dp, 26, Art.WHITE, Art.LIGHT, -1, tw);
            a.text("Let your muscles grow", tx, pad + 64 * dp, 12, Art.MUTED, Art.LIGHT, -1, tw);
        } else {
            boolean done = w.optBoolean("done");
            a.text(w.optString("name"), tx, pad + 46 * dp, 26, Art.WHITE, Art.LIGHT, -1, tw - (done ? 70 * dp : 0));
            a.text(done ? "Done today · nice work" : w.optString("focus") + " · ~" + w.optInt("minutes") + " min",
                tx, pad + 64 * dp, 12, done ? Art.alpha(PINK, 1) : Art.MUTED, Art.LIGHT, -1, tw);
            if (done) a.pill("done ✓", a.w - pad, pad, 11, 0xFF2A0A1C, PINK);
        }

        JSONArray week = f ? g.optJSONArray("week") : null;
        if (week == null || a.h < 120 * dp) return;
        int n = week.length();
        float stripTop = a.h - pad - 34 * dp, colW = (a.w - 2 * pad) / Math.max(1, n);
        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG), line = new Paint(Paint.ANTI_ALIAS_FLAG);
        line.setStyle(Paint.Style.STROKE);
        line.setStrokeWidth(1.4f * dp);
        for (int i = 0; i < n; i++) {
            JSONObject d = week.optJSONObject(i);
            float cx = pad + colW * i + colW / 2;
            boolean rest = d.isNull("s"), done = d.optBoolean("done"), isToday = d.optBoolean("today");
            float cw = Math.min(colW - 8 * dp, 34 * dp), ch = 18 * dp;
            RectF cap = new RectF(cx - cw / 2, stripTop, cx + cw / 2, stripTop + ch);
            if (rest) {
                fill.setColor(0x33FFFFFF);
                a.c.drawCircle(cx, stripTop + ch / 2, 2.2f * dp, fill);
            } else if (done) {
                fill.setColor(PINK);
                a.c.drawRoundRect(cap, ch / 2, ch / 2, fill);
            } else {
                line.setColor(Art.alpha(PINK, 0.55f));
                a.c.drawRoundRect(cap, ch / 2, ch / 2, line);
            }
            if (isToday) {
                line.setColor(0xFFFFFFFF);
                RectF ring = new RectF(cap.left - 3 * dp, cap.top - 3 * dp, cap.right + 3 * dp, cap.bottom + 3 * dp);
                a.c.drawRoundRect(ring, ch / 2 + 3 * dp, ch / 2 + 3 * dp, line);
            }
            String label = rest ? d.optString("d") : d.optString("s");
            if (colW < 40 * dp || label.length() > 5) label = d.optString("d");
            a.text(label, cx, a.h - pad + 2 * dp, 9.5f, isToday ? Art.WHITE : Art.FAINT, Art.MEDIUM, 0, colW);
        }
    }

    @Override
    String describe(JSONObject s, String today) {
        JSONObject g = signedIn(s) ? s.optJSONObject("gym") : null;
        JSONObject w = g == null ? null : g.optJSONObject("today");
        return g == null ? "UltraHabit gym plan" : "Gym: " + (w == null ? "rest day" : w.optString("name"));
    }

    @Override
    String opens() { return "gym"; }
}
