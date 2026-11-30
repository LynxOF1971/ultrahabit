package app.dayline.tasks;

import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;

// "Coming up" (4×2): how many tasks are planned, and the next ones with their day.
public class UpcomingWidget extends BaseWidget {
    @Override
    void paint(Context ctx, JSONObject s, String today, Art a) {
        float dp = a.dp, pad = 22 * dp;
        a.card(Art.TEAL, 0.6f, 0);
        if (!signedIn(s)) { a.message("Open UltraHabit to sign in"); return; }
        a.text("coming", pad, pad + 10 * dp, 13, Art.MUTED, Art.LIGHT);
        a.text("up", pad, pad + 27 * dp, 15, Art.WHITE, Art.LIGHT);
        JSONArray list = s.optJSONArray("upcoming");
        int count = 0;
        float colX = a.w * 0.42f, colW = a.w - colX - pad;
        if (list != null) {
            for (int i = 0; i < list.length(); i++) {
                JSONObject t = list.optJSONObject(i);
                String date = t.optString("date");
                if (date.compareTo(today) <= 0) continue; // today or past: not "coming up"
                if (count < 4) {
                    float y = pad + 12 * dp + count * 25 * dp;
                    a.pill(dayLabel(date), a.w - pad, y - 12 * dp, 9.5f, 0xFF9DF0E0, 0x2E2BB6A3);
                    a.text(t.optString("title"), colX, y, 12.5f, Art.SOFT, Art.LIGHT, -1, colW - 70 * dp);
                }
                count++;
            }
        }
        if (count == 0) a.text("Nothing planned. Tap to plan.", colX, a.h * 0.42f, 12.5f, Art.SOFT, Art.LIGHT, -1, colW);
        float bw = a.text(String.valueOf(count), pad - 2 * dp, a.h - pad + 2 * dp, 56, Art.WHITE, Art.THIN);
        a.text("planned", pad + bw + 4 * dp, a.h - pad, 11, Art.MUTED, Art.LIGHT);
    }

    @Override
    String describe(JSONObject s, String today) {
        return "UltraHabit: tasks coming up";
    }
}
