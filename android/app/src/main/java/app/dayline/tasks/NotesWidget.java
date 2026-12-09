package app.dayline.tasks;

import android.content.Context;
import android.graphics.Paint;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

// "Notes" (4×2): your notes, priority first. The top note is big with its first line and
// next reminder; the rest are rows. The round + in the corner starts a new note.
public class NotesWidget extends BaseWidget {
    @Override
    void paint(Context ctx, JSONObject s, String today, Art a) {
        float dp = a.dp, pad = 18 * dp;
        int color = Art.ACCENT;
        a.card(color, 0.3f, 0);
        // the + button (a tap there opens a new note)
        float pr = 15 * dp, pcx = a.w - pad - pr + 2 * dp, pcy = pad + pr - 4 * dp;
        a.glowDot(pcx, pcy, 15, color);
        Paint plus = new Paint(Paint.ANTI_ALIAS_FLAG);
        plus.setStyle(Paint.Style.STROKE);
        plus.setStrokeWidth(2.4f * dp);
        plus.setStrokeCap(Paint.Cap.ROUND);
        plus.setColor(0xFF0B0F0D);
        a.c.drawLine(pcx - 6 * dp, pcy, pcx + 6 * dp, pcy, plus);
        a.c.drawLine(pcx, pcy - 6 * dp, pcx, pcy + 6 * dp, plus);

        if (!signedIn(s)) { a.message("Open UltraHabit to sign in"); return; }
        JSONObject n = s.optJSONObject("notes");
        JSONArray items = n == null ? null : n.optJSONArray("items");
        int count = n == null ? 0 : n.optInt("count", 0), pri = n == null ? 0 : n.optInt("priority", 0);
        float tw = a.w - 2 * pad;
        a.text(count == 0 ? "notes" : "notes · " + count + (pri > 0 ? " · " + pri + " priority" : ""), pad, pad + 8 * dp, 12.5f, Art.MUTED, Art.LIGHT, -1, tw - 40 * dp);

        if (items == null || items.length() == 0) {
            a.text("Write it down", pad, a.h - pad - 26 * dp, 24, Art.WHITE, Art.BOLD, -1, tw);
            a.text("Tap + for a new note. Priority notes remind you.", pad, a.h - pad - 6 * dp, 12, Art.MUTED, Art.LIGHT, -1, tw);
            return;
        }

        // top note: big
        JSONObject top = items.optJSONObject(0);
        float y = pad + 40 * dp;
        boolean topPri = top.optBoolean("priority");
        String when = top.optString("when", ""), checks = top.optString("checks", "");
        float tx = pad;
        if (topPri) {
            a.glowDot(pad + 4 * dp, y - 6.5f * dp, 4, color);
            tx = pad + 16 * dp;
        }
        a.text(top.optString("title"), tx, y, 19, Art.WHITE, Art.BOLD, -1, a.w - tx - pad);
        y += 18 * dp;
        String line = top.optString("line", "");
        String meta = !when.isEmpty() ? "⏰ " + when : !checks.isEmpty() ? "✓ " + checks : "";
        if (!meta.isEmpty()) {
            float mw = a.text(meta, pad, y, 12, topPri ? color : Art.SOFT, Art.MEDIUM, -1, tw);
            if (!line.isEmpty()) a.text("  ·  " + line, pad + mw, y, 12, Art.MUTED, Art.LIGHT, -1, tw - mw);
        } else if (!line.isEmpty()) {
            a.text(line, pad, y, 12, Art.MUTED, Art.LIGHT, -1, tw);
        }

        // the rest: rows
        float rowH = 21 * dp;
        y += 12 * dp;
        Paint sep = new Paint();
        sep.setColor(0x14FFFFFF);
        for (int i = 1; i < items.length(); i++) {
            if (y + rowH > a.h - pad + 6 * dp) break;
            a.c.drawRect(pad, y, a.w - pad, y + Math.max(1, dp * 0.8f), sep);
            JSONObject it = items.optJSONObject(i);
            float ry = y + 15 * dp;
            boolean p = it.optBoolean("priority");
            Paint dot = new Paint(Paint.ANTI_ALIAS_FLAG);
            dot.setColor(p ? color : 0x52FFFFFF);
            a.c.drawCircle(pad + 4 * dp, ry - 4.5f * dp, 3 * dp, dot);
            String right = !it.optString("when").isEmpty() ? it.optString("when") : it.optString("checks");
            float rw = right.isEmpty() ? 0 : a.measure(right, 11, Art.MEDIUM) + 8 * dp;
            if (!right.isEmpty()) a.text(right, a.w - pad, ry, 11, p ? color : Art.FAINT, Art.MEDIUM, 1, 0);
            a.text(it.optString("title"), pad + 16 * dp, ry, 13.5f, p ? Art.WHITE : Art.SOFT, p ? Art.MEDIUM : Art.LIGHT, -1, tw - 16 * dp - rw);
            y += rowH;
        }
    }

    @Override
    String describe(JSONObject s, String today) {
        JSONObject n = s.optJSONObject("notes");
        return "UltraHabit notes: " + (n == null ? 0 : n.optInt("count", 0)) + " notes";
    }

    @Override
    String opens() { return "notes"; }

    @Override
    int layout() { return R.layout.widget_notes; }

    @Override
    void extras(Context ctx, RemoteViews v) {
        v.setOnClickPendingIntent(R.id.note_add, openIntent(ctx, "note-new"));
    }
}
