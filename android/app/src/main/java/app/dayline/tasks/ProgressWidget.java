package app.dayline.tasks;

import android.content.Context;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.BlurMaskFilter;
import org.json.JSONObject;

// "Progress" (2×2): a gauge with fine ticks, a glowing arc and a huge thin percentage.
public class ProgressWidget extends BaseWidget {
    @Override int defaultWidth() { return 150; }
    @Override int defaultHeight() { return 150; }

    @Override
    void paint(Context ctx, JSONObject s, String today, Art a) {
        float dp = a.dp;
        boolean f = fresh(s, today);
        int done = f ? s.optInt("done", 0) : 0, total = f ? s.optInt("total", 0) : 0;
        float p = total > 0 ? (float) done / total : 0;
        a.card(Art.ACCENT, 0.4f + 0.6f * p, 0);
        if (!signedIn(s)) { a.message("Sign in"); return; }

        float cx = a.w / 2f, cy = a.h * 0.56f, R = Math.min(a.w, a.h) * 0.36f;
        float start = 144f, sweep = 252f; // degrees, like a speedometer
        Paint tick = new Paint(Paint.ANTI_ALIAS_FLAG);
        tick.setStrokeWidth(1 * dp);
        for (int i = 0; i <= 48; i++) {
            double t = Math.toRadians(start + sweep * i / 48.0);
            boolean lng = i % 6 == 0;
            float r1 = R + 7 * dp, r2 = R + (lng ? 12 : 10) * dp;
            tick.setColor(i / 48f <= p && p > 0 ? 0xB3B8F35A : 0x2EFFFFFF);
            a.c.drawLine(cx + (float) Math.cos(t) * r1, cy + (float) Math.sin(t) * r1, cx + (float) Math.cos(t) * r2, cy + (float) Math.sin(t) * r2, tick);
        }
        RectF oval = new RectF(cx - R, cy - R, cx + R, cy + R);
        Paint track = new Paint(Paint.ANTI_ALIAS_FLAG);
        track.setStyle(Paint.Style.STROKE);
        track.setStrokeCap(Paint.Cap.ROUND);
        track.setStrokeWidth(5 * dp);
        track.setColor(0x14FFFFFF);
        a.c.drawArc(oval, start, sweep, false, track);
        if (p > 0) {
            Shader grad = new LinearGradient(cx - R, 0, cx + R, 0, Art.TEAL, Art.ACCENT, Shader.TileMode.CLAMP);
            Paint glow = new Paint(track);
            glow.setShader(grad);
            glow.setStrokeWidth(10 * dp);
            glow.setAlpha(150);
            glow.setMaskFilter(new BlurMaskFilter(6 * dp, BlurMaskFilter.Blur.NORMAL));
            a.c.drawArc(oval, start, sweep * p, false, glow);
            Paint arc = new Paint(track);
            arc.setShader(grad);
            a.c.drawArc(oval, start, sweep * p, false, arc);
            double e = Math.toRadians(start + sweep * p);
            a.glowDot(cx + (float) Math.cos(e) * R, cy + (float) Math.sin(e) * R, 4.5f, 0xFFFFFFFF);
        }
        a.pill("today", cx + 22 * dp, cy - R * 0.45f, 10, Art.SOFT, 0x14FFFFFF);
        String pct = String.valueOf(Math.round(p * 100));
        float base = a.h - 22 * dp, big = 46;
        float tw = a.text(pct, cx - 6 * dp, base, big, Art.WHITE, Art.THIN, 0, 0);
        a.text("%", cx - 6 * dp + tw / 2 + 1 * dp, base - big * 0.5f * dp, 14, Art.WHITE, Art.LIGHT);
    }

    @Override
    String describe(JSONObject s, String today) {
        boolean f = fresh(s, today);
        int done = f ? s.optInt("done", 0) : 0, total = f ? s.optInt("total", 0) : 0;
        return "UltraHabit progress: " + (total > 0 ? Math.round(100f * done / total) : 0) + " percent of today's tasks done";
    }
}
