package app.dayline.tasks;

import android.content.Context;
import android.graphics.Paint;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

// "Today" (4×2): a huge thin "3/5", today's points, and the next tasks. Lime light
// from below that gets brighter as you finish more of the day.
public class DaylineWidget extends BaseWidget {
    @Override
    void paint(Context ctx, JSONObject s, String today, Art a) {
        float dp = a.dp, pad = 22 * dp;
        boolean f = fresh(s, today);
        int done = f ? s.optInt("done", 0) : 0, total = f ? s.optInt("total", 0) : 0, points = f ? s.optInt("points", 0) : 0;
        float p = total > 0 ? (float) done / total : 0;
        a.card(Art.ACCENT, 0.35f + 0.65f * p, 0);
        if (!signedIn(s)) { a.message("Open UltraHabit to sign in"); return; }

        a.text("today", pad, pad + 10 * dp, 13, Art.MUTED, Art.LIGHT);
        a.text(new SimpleDateFormat("EEE, MMM d", Locale.getDefault()).format(new Date()), pad, pad + 26 * dp, 11, Art.FAINT, Art.LIGHT);
        a.pill((points > 0 ? "+" : "") + points + " pts", a.w - pad, pad - 4 * dp, 11, Art.ACCENT, 0x14FFFFFF);

        float big = a.h * 0.44f / dp, base = a.h - pad + 2 * dp;
        float bw = a.text(String.valueOf(done), pad - 3 * dp, base, big, Art.WHITE, Art.THIN);
        String of = "/" + total;
        float sw = a.text(of, pad + bw, base, big * 0.42f, Art.MUTED, Art.THIN);
        a.text("tasks", pad + bw + sw + 6 * dp, base - 14 * dp, 11, Art.MUTED, Art.LIGHT);
        a.text("done", pad + bw + sw + 6 * dp, base - 1 * dp, 11, Art.MUTED, Art.LIGHT);

        float colX = a.w * 0.52f, colW = a.w - colX - pad;
        JSONArray tasks = f ? s.optJSONArray("tasks") : null;
        int shown = 0;
        Paint ring = new Paint(Paint.ANTI_ALIAS_FLAG);
        ring.setStyle(Paint.Style.STROKE);
        ring.setStrokeWidth(1.2f * dp);
        ring.setColor(0x73FFFFFF);
        if (tasks != null) {
            for (int i = 0; i < tasks.length() && shown < 3; i++, shown++) {
                float y = a.h * 0.48f + shown * 20 * dp;
                a.c.drawCircle(colX + 5 * dp, y - 4 * dp, 4.5f * dp, ring);
                a.text(tasks.optString(i), colX + 16 * dp, y, 12.5f, Art.SOFT, Art.LIGHT, -1, colW - 16 * dp);
            }
        }
        if (shown == 0) {
            a.text(total > 0 ? "All done for today" : (f ? "Tap to add a task" : "New day. Tap to plan"), colX, a.h * 0.52f, 12.5f, Art.SOFT, Art.LIGHT, -1, colW);
        }
        int more = Math.max(0, total - done - shown);
        if (more > 0) a.text("+" + more + " more", colX + 16 * dp, a.h * 0.48f + 3 * 20 * dp, 11, Art.FAINT, Art.LIGHT);
    }

    @Override
    String describe(JSONObject s, String today) {
        if (!signedIn(s)) return "UltraHabit: open the app to sign in";
        boolean f = fresh(s, today);
        return "UltraHabit today: " + (f ? s.optInt("done", 0) : 0) + " of " + (f ? s.optInt("total", 0) : 0) + " tasks done";
    }
}
