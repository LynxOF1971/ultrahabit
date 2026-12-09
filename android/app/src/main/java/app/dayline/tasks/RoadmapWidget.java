package app.dayline.tasks;

import android.content.Context;
import android.graphics.Paint;
import android.graphics.Path;
import org.json.JSONArray;
import org.json.JSONObject;

// "Roadmap" (4×2): your latest roadmap as a little road climbing from the start (bottom)
// to the goal (top), the walked part lit up, plus the title and the next step.
public class RoadmapWidget extends BaseWidget {
    @Override
    void paint(Context ctx, JSONObject s, String today, Art a) {
        float dp = a.dp, pad = 20 * dp;
        a.card(Art.ACCENT, 0.45f, 0);
        if (!signedIn(s)) { a.message("Open UltraHabit to sign in"); return; }
        JSONObject r = s.optJSONObject("roadmap");
        if (r == null) {
            a.text("roadmap", pad, pad + 12 * dp, 13, Art.MUTED, Art.LIGHT);
            a.text("Plan a big target", pad, a.h / 2f + 8 * dp, 22, Art.WHITE, Art.LIGHT, -1, a.w - 2 * pad);
            a.text("Split it into steps in UltraHabit", pad, a.h / 2f + 28 * dp, 12, Art.MUTED, Art.LIGHT, -1, a.w - 2 * pad);
            return;
        }
        JSONArray steps = r.optJSONArray("steps");
        int n = steps == null ? 0 : steps.length(), at = r.optInt("at", 0), done = r.optInt("done", 0);

        // The road on the left: start at the bottom, goal at the top.
        float roadW = Math.min(a.w * 0.34f, 110 * dp), top = pad + 6 * dp, bot = a.h - pad - 4 * dp;
        int first = 0, count = n;
        final int MAX = Math.max(3, (int) ((bot - top) / (22 * dp)) - 1);
        if (n > MAX) { first = Math.max(0, Math.min(n - MAX, at - MAX / 2)); count = MAX; }
        int k = count + 2; // start, steps shown, goal
        float[][] p = new float[k][2];
        for (int i = 0; i < k; i++) {
            p[i][0] = pad + (i == 0 || i == k - 1 ? roadW / 2 : (i % 2 == 1 ? roadW * 0.18f : roadW * 0.82f));
            p[i][1] = bot - (bot - top) * i / (k - 1);
        }
        Path all = new Path();
        all.moveTo(p[0][0], p[0][1]);
        for (int i = 1; i < k; i++) {
            float my = (p[i - 1][1] + p[i][1]) / 2;
            all.cubicTo(p[i - 1][0], my, p[i][0], my, p[i][0], p[i][1]);
        }
        Paint bed = new Paint(Paint.ANTI_ALIAS_FLAG);
        bed.setStyle(Paint.Style.STROKE);
        bed.setStrokeWidth(12 * dp);
        bed.setStrokeCap(Paint.Cap.ROUND);
        bed.setColor(0x0FFFFFFF);
        a.c.drawPath(all, bed);
        Paint dash = new Paint(bed);
        dash.setStrokeWidth(1.2f * dp);
        dash.setColor(0x40FFFFFF);
        dash.setPathEffect(new android.graphics.DashPathEffect(new float[] { 2 * dp, 5 * dp }, 0));
        a.c.drawPath(all, dash);
        // walked part: start + finished steps shown
        int walked = Math.max(0, Math.min(k - 1, (at >= n && n > 0) ? k - 1 : at - first));
        if (walked > 0) {
            Path w = new Path();
            w.moveTo(p[0][0], p[0][1]);
            for (int i = 1; i <= walked; i++) {
                float my = (p[i - 1][1] + p[i][1]) / 2;
                w.cubicTo(p[i - 1][0], my, p[i][0], my, p[i][0], p[i][1]);
            }
            a.glowStroke(w, Art.ACCENT, 2.4f, 4);
        }
        Paint dot = new Paint(Paint.ANTI_ALIAS_FLAG), ring = new Paint(Paint.ANTI_ALIAS_FLAG);
        ring.setStyle(Paint.Style.STROKE);
        ring.setStrokeWidth(1.6f * dp);
        for (int i = 0; i < k; i++) {
            float x = p[i][0], y = p[i][1];
            if (i == 0) {
                dot.setColor(Art.ACCENT);
                a.c.drawCircle(x, y, 3.2f * dp, dot);
                continue;
            }
            if (i == k - 1) {
                boolean reached = at >= n && n > 0;
                if (reached) a.glowDot(x, y, 6, Art.ACCENT);
                else {
                    dot.setColor(0xFF0B0D0C);
                    a.c.drawCircle(x, y, 7 * dp, dot);
                    ring.setColor(Art.ACCENT);
                    a.c.drawCircle(x, y, 7 * dp, ring);
                    a.c.drawCircle(x, y, 2.4f * dp, ring);
                }
                continue;
            }
            int si = first + i - 1;
            JSONObject st = steps.optJSONObject(si);
            boolean d = st != null && st.optBoolean("done");
            if (d) {
                dot.setColor(Art.ACCENT);
                a.c.drawCircle(x, y, 5 * dp, dot);
            } else {
                dot.setColor(0xFF0B0D0C);
                a.c.drawCircle(x, y, 5 * dp, dot);
                ring.setColor(si == at ? 0xFFFFFFFF : 0x59FFFFFF);
                a.c.drawCircle(x, y, 5 * dp, ring);
                if (si == at) {
                    ring.setColor(Art.alpha(Art.ACCENT, 0.35f));
                    a.c.drawCircle(x, y, 9 * dp, ring);
                }
            }
        }

        // Words on the right.
        float tx = pad + roadW + 14 * dp, tw = a.w - tx - pad;
        a.text("roadmap", tx, pad + 12 * dp, 12.5f, Art.MUTED, Art.LIGHT, -1, tw);
        float th = a.block(r.optString("title"), tx, pad + 20 * dp, tw, 19, Art.WHITE, Art.LIGHT, 1.0f, 2);
        float y = pad + 20 * dp + th + 16 * dp;
        String next = at < n ? steps.optJSONObject(at).optString("t") : null;
        a.text(n == 0 ? "No steps yet" : at >= n ? "Target reached 🎉" : done + " of " + n + " steps", tx, y, 12, Art.alpha(Art.ACCENT, 1), Art.MEDIUM, -1, tw);
        if (next != null && y + 18 * dp < a.h - pad + 4 * dp) a.text("Next: " + next, tx, y + 17 * dp, 12, Art.SOFT, Art.LIGHT, -1, tw);
    }

    @Override
    String describe(JSONObject s, String today) {
        JSONObject r = signedIn(s) ? s.optJSONObject("roadmap") : null;
        return r == null ? "UltraHabit roadmap" : "Roadmap " + r.optString("title") + ": " + r.optInt("done") + " of " + r.optJSONArray("steps").length() + " steps";
    }

    @Override
    String opens() { return "roadmap"; }
}
