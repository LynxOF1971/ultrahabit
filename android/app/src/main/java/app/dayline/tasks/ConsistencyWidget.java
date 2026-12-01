package app.dayline.tasks;

import android.content.Context;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import org.json.JSONArray;
import org.json.JSONObject;

// "Consistency" (4×2): your points per day for 14 days as a neon line with glowing
// dots and drop lines, the top member as a grey dashed line, and your daily average huge.
public class ConsistencyWidget extends BaseWidget {
    @Override int defaultHeight() { return 160; }

    @Override
    void paint(Context ctx, JSONObject s, String today, Art a) {
        float dp = a.dp, pad = 20 * dp;
        JSONObject g = signedIn(s) ? s.optJSONObject("graph") : null;
        float[] mine = g == null ? null : nums(g.optJSONArray("mine"));
        a.card(Art.ACCENT, 0.85f, 0);
        if (!signedIn(s)) { a.message("Open UltraHabit to sign in"); return; }
        if (mine == null || mine.length < 2) { a.message("Finish a few tasks to see your curve"); return; }
        float[] top = nums(g.optJSONArray("top"));
        String topName = g.optString("topName", "");

        a.text("consistency · 14 days", pad, pad + 8 * dp, 11.5f, Art.MUTED, Art.LIGHT);
        a.pill(g.optInt("active", 0) + "/14 active", a.w - pad, pad - 6 * dp, 10, Art.SOFT, 0x14FFFFFF);

        float lo = 0, hi = 10;
        for (float v : mine) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
        if (top != null) for (float v : top) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
        float yTop = pad + 26 * dp, yBot = a.h * 0.58f;
        float[][] pts = new float[mine.length][2];
        for (int i = 0; i < mine.length; i++) pts[i] = new float[] { x(i, mine.length, a), y(mine[i], lo, hi, yTop, yBot) };

        if (top != null && top.length == mine.length) {
            float[][] tp = new float[top.length][2];
            for (int i = 0; i < top.length; i++) tp[i] = new float[] { x(i, top.length, a), y(top[i], lo, hi, yTop, yBot) };
            Paint grey = new Paint(Paint.ANTI_ALIAS_FLAG);
            grey.setStyle(Paint.Style.STROKE);
            grey.setStrokeWidth(1.4f * dp);
            grey.setColor(0x73B9BFBC);
            grey.setPathEffect(new DashPathEffect(new float[] { 4 * dp, 5 * dp }, 0));
            a.c.drawPath(Art.monotone(tp), grey);
        }

        int peak = 0;
        for (int i = 1; i < mine.length; i++) if (mine[i] > mine[peak]) peak = i;
        int[] marks = { 2, 6, mine.length - 2 };
        for (int i : new int[] { 2, 6, peak, mine.length - 2 }) {
            if (i < 0 || i >= mine.length) continue;
            a.line(pts[i][0], pts[i][1], pts[i][0], a.h * 0.66f, 0x386CFF3F, 1, false);
        }
        a.glowStroke(Art.monotone(pts), Art.ACCENT, 2.6f, 8);
        for (int i : marks) if (i >= 0 && i < mine.length && i != peak) a.glowDot(pts[i][0], pts[i][1], 3.2f, Art.ACCENT);
        a.glowDot(pts[peak][0], pts[peak][1], 7, 0xFFFFFFFF);

        float base = a.h - 16 * dp;
        float bw = a.text(String.valueOf(g.optInt("avg", 0)), pad - 2 * dp, base, 44, Art.WHITE, Art.THIN);
        a.text("avg pts", pad + bw + 6 * dp, base - 14 * dp, 11, Art.MUTED, Art.LIGHT);
        a.text("a day", pad + bw + 6 * dp, base - 1 * dp, 11, Art.MUTED, Art.LIGHT);
        if (top != null && !topName.isEmpty()) {
            float sum = 0;
            for (float v : top) sum += v;
            String label = "@" + topName + " " + Math.round(sum / top.length);
            float tw = a.text(label, a.w - pad, base - 1 * dp, 11, 0xB3ECF3EE, Art.LIGHT, 1, a.w * 0.4f);
            a.line(a.w - pad - tw - 22 * dp, base - 5 * dp, a.w - pad - tw - 6 * dp, base - 5 * dp, 0x99B9BFBC, 1.4f, true);
        }
    }

    private static float x(int i, int n, Art a) {
        return -6 * a.dp + i * (a.w + 12 * a.dp) / Math.max(1, n - 1);
    }

    private static float y(float v, float lo, float hi, float top, float bot) {
        return top + (1 - (v - lo) / (hi - lo)) * (bot - top);
    }

    private static float[] nums(JSONArray arr) {
        if (arr == null) return null;
        float[] r = new float[arr.length()];
        for (int i = 0; i < r.length; i++) r[i] = (float) arr.optDouble(i, 0);
        return r;
    }

    @Override
    String describe(JSONObject s, String today) {
        JSONObject g = signedIn(s) ? s.optJSONObject("graph") : null;
        return g == null ? "UltraHabit consistency" : "UltraHabit consistency: " + g.optInt("active") + " of 14 days active, " + g.optInt("avg") + " points a day on average";
    }
}
