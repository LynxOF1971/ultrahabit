package app.dayline.tasks;

import android.content.Context;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import org.json.JSONArray;
import org.json.JSONObject;

// "Habits" (4×2): one glass capsule per habit, filling up as you go; full ones glow white.
public class HabitsWidget extends BaseWidget {
    @Override
    void paint(Context ctx, JSONObject s, String today, Art a) {
        float dp = a.dp, pad = 22 * dp;
        a.card(Art.BLUE, 0.55f, 0);
        JSONArray habits = signedIn(s) ? s.optJSONArray("habits") : null;
        if (!signedIn(s)) { a.message("Open UltraHabit to sign in"); return; }
        a.text("daily", pad, pad + 10 * dp, 13, Art.MUTED, Art.LIGHT);
        a.text("habits", pad, pad + 27 * dp, 15, Art.WHITE, Art.LIGHT);
        if (habits == null || habits.length() == 0) {
            a.text("Tap to add water, gym,", a.w * 0.42f, a.h * 0.5f, 12.5f, Art.SOFT, Art.LIGHT);
            a.text("study or sleep", a.w * 0.42f, a.h * 0.5f + 18 * dp, 12.5f, Art.SOFT, Art.LIGHT);
            return;
        }
        boolean f = fresh(s, today); // a new day starts every habit at 0
        int n = Math.min(6, habits.length()), done = 0;
        float area = a.w * 0.56f, x0 = a.w - pad - area;
        float cw = Math.min(26 * dp, area / n - 8 * dp), gap = n > 1 ? (area - cw * n) / (n - 1) : 0;
        float top = pad, bot = a.h - pad - 14 * dp, ch = bot - top;
        Paint shell = new Paint(Paint.ANTI_ALIAS_FLAG);
        shell.setColor(0x12FFFFFF);
        for (int i = 0; i < habits.length(); i++) {
            JSONObject h = habits.optJSONObject(i);
            int target = Math.max(1, h.optInt("target", 1)), value = f ? h.optInt("value", 0) : 0;
            float fill = Math.min(1f, (float) value / target);
            if (fill >= 1) done++;
            if (i >= n) continue;
            float x = x0 + i * (cw + gap);
            RectF cap = new RectF(x, top, x + cw, bot);
            a.c.drawRoundRect(cap, cw / 2, cw / 2, shell);
            if (fill > 0) {
                float fh = Math.max(cw, ch * fill);
                RectF lvl = new RectF(x, bot - fh, x + cw, bot);
                a.c.save();
                Path clip = new Path();
                clip.addRoundRect(cap, cw / 2, cw / 2, Path.Direction.CW);
                a.c.clipPath(clip);
                Paint lp = new Paint(Paint.ANTI_ALIAS_FLAG);
                if (fill >= 1) {
                    lp.setColor(0xFFFFFFFF);
                    a.c.drawRoundRect(lvl, cw / 2, cw / 2, lp);
                } else {
                    lp.setShader(new LinearGradient(0, bot - fh, 0, bot, 0xFF7FB0FF, Art.BLUE, Shader.TileMode.CLAMP));
                    a.c.drawRoundRect(lvl, cw / 2, cw / 2, lp);
                }
                a.c.restore();
            }
            String name = h.optString("name");
            String label = name.length() > 3 ? name.substring(0, 3) : name;
            a.text(label.toLowerCase(), x + cw / 2, a.h - pad + 2 * dp, 9.5f, fill >= 1 ? Art.WHITE : Art.FAINT, Art.MEDIUM, 0, 0);
        }
        float bw = a.text(String.valueOf(done), pad - 2 * dp, a.h - pad + 2 * dp, 52, Art.WHITE, Art.THIN);
        a.text("/" + habits.length(), pad + bw, a.h - pad + 2 * dp, 22, Art.MUTED, Art.THIN);
    }

    @Override
    String describe(JSONObject s, String today) {
        JSONArray habits = signedIn(s) ? s.optJSONArray("habits") : null;
        return "UltraHabit habits" + (habits == null ? "" : ": " + habits.length() + " habits");
    }
}
