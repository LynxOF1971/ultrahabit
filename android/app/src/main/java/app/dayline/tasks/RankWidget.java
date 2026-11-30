package app.dayline.tasks;

import android.content.Context;
import android.graphics.BlurMaskFilter;
import android.graphics.Paint;
import org.json.JSONObject;

// "Rank" (4×2): a ruler of fine ticks with a needle at your place, and a huge thin "#2".
public class RankWidget extends BaseWidget {
    @Override
    void paint(Context ctx, JSONObject s, String today, Art a) {
        float dp = a.dp, pad = 22 * dp;
        a.card(Art.ORANGE, 0.9f, 0);
        JSONObject rank = signedIn(s) ? s.optJSONObject("rank") : null;
        if (!signedIn(s)) { a.message("Open UltraHabit to sign in"); return; }
        a.text("discipline rank", a.w / 2f, pad + 8 * dp, 13, Art.MUTED, Art.LIGHT, 0, 0);
        a.text("this week", a.w / 2f, pad + 23 * dp, 10.5f, Art.FAINT, Art.LIGHT, 0, 0);
        if (rank == null) { a.message("Open UltraHabit to load the rank"); return; }
        int me = rank.optInt("me", 1), of = Math.max(1, rank.optInt("of", 1)), points = rank.optInt("points", 0);

        // wide, shallow arc of ticks
        float chord = a.w * 0.78f, sag = 16 * dp, R = chord * chord / (8 * sag) + sag / 2;
        float cx = a.w / 2f, cy = a.h * 0.36f + R;
        double half = Math.asin(chord / 2 / R);
        Paint tick = new Paint(Paint.ANTI_ALIAS_FLAG);
        tick.setStrokeWidth(1 * dp);
        for (int i = 0; i <= 64; i++) {
            double t = -Math.PI / 2 - half + 2 * half * i / 64.0;
            boolean lng = i % 8 == 0;
            float r2 = R - (lng ? 11 : 6) * dp;
            tick.setColor(lng ? 0x80FFFFFF : 0x38FFFFFF);
            a.c.drawLine(cx + (float) Math.cos(t) * R, cy + (float) Math.sin(t) * R, cx + (float) Math.cos(t) * r2, cy + (float) Math.sin(t) * r2, tick);
        }
        float pos = of > 1 ? 1 - (float) (me - 1) / (of - 1) : 1;
        double tn = -Math.PI / 2 - half + 2 * half * pos;
        Paint needle = new Paint(Paint.ANTI_ALIAS_FLAG);
        needle.setStrokeWidth(1.6f * dp);
        needle.setStrokeCap(Paint.Cap.ROUND);
        needle.setColor(0xFFFFFFFF);
        Paint halo = new Paint(needle);
        halo.setStrokeWidth(4 * dp);
        halo.setAlpha(140);
        halo.setMaskFilter(new BlurMaskFilter(4 * dp, BlurMaskFilter.Blur.NORMAL));
        float x1 = cx + (float) Math.cos(tn) * (R + 10 * dp), y1 = cy + (float) Math.sin(tn) * (R + 10 * dp);
        float x2 = cx + (float) Math.cos(tn) * (R - 20 * dp), y2 = cy + (float) Math.sin(tn) * (R - 20 * dp);
        a.c.drawLine(x1, y1, x2, y2, halo);
        a.c.drawLine(x1, y1, x2, y2, needle);

        float big = 64, base = a.h - 18 * dp;
        float tw = a.text("#" + me, a.w / 2f, base, big, Art.WHITE, Art.THIN, 0, 0);
        a.text("of " + of, a.w / 2f + tw / 2 + 4 * dp, base - big * 0.55f * dp, 12, Art.MUTED, Art.LIGHT);
        a.text(points + " pts", a.w / 2f - tw / 2 - 6 * dp, base - big * 0.55f * dp, 12, Art.MUTED, Art.LIGHT, 1, 0);
    }

    @Override
    String describe(JSONObject s, String today) {
        JSONObject r = signedIn(s) ? s.optJSONObject("rank") : null;
        return r == null ? "UltraHabit rank" : "UltraHabit rank: number " + r.optInt("me") + " of " + r.optInt("of") + " this week";
    }
}
