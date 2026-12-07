package app.dayline.tasks;

import android.content.Context;
import android.content.SharedPreferences;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONObject;

// Pomodoro on the phone itself, so the notification, the lock screen and the widget can
// pause, skip and start rounds without opening UltraHabit. Same rules as www/js/pomodoro.js:
// 25 min focus, 5 min break, four rounds, then a 15 min long break.
//
// The app sends its state here whenever a phase starts (FocusTimerPlugin.pomoSet). When a
// button here changes it, FocusTimer marks a new "stamp" and the app copies it back on open.
final class Pomodoro {
    static final String ID = "pomodoro";
    static final String PREFS = "ultrahabit_pomodoro";
    static final int ROUNDS = 4;
    static final long FOCUS = 25 * 60_000L, SHORT = 5 * 60_000L, LONG = 15 * 60_000L;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    // { subject, round, phase: focus|short|long, focused, day }
    static JSONObject load(Context c) {
        try {
            String raw = prefs(c).getString("state", null);
            if (raw != null) return new JSONObject(raw);
        } catch (Exception ignored) {}
        JSONObject s = new JSONObject();
        try {
            s.put("subject", "Study").put("round", 1).put("phase", "focus").put("focused", 0).put("day", today());
        } catch (Exception ignored) {}
        return s;
    }

    static void save(Context c, JSONObject s) {
        prefs(c).edit().putString("state", s.toString()).apply();
    }

    static void save(Context c, String json) {
        try {
            save(c, new JSONObject(json));
        } catch (Exception ignored) {}
    }

    static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    static long length(String phase) {
        return "short".equals(phase) ? SHORT : "long".equals(phase) ? LONG : FOCUS;
    }

    static String title(JSONObject s) {
        String phase = s.optString("phase", "focus");
        int round = s.optInt("round", 1);
        if ("focus".equals(phase)) return "Focus " + round + "/" + ROUNDS + " · " + s.optString("subject", "Study");
        if ("long".equals(phase)) return "Long break · well done";
        return "Break · then focus " + (round + 1) + "/" + ROUNDS;
    }

    // Focus rounds finished today.
    static int focusedToday(Context c) {
        JSONObject s = load(c);
        return today().equals(s.optString("day")) ? s.optInt("focused", 0) : 0;
    }

    static boolean active(Context c) {
        return ID.equals(FocusTimer.prefs(c).getString("taskId", null));
    }

    // Starts the phase saved in the state.
    static void run(Context c, JSONObject s) {
        save(c, s);
        long len = length(s.optString("phase", "focus"));
        BaseWidget.load(c); // reads the theme colour
        int color = FocusTimer.prefs(c).getInt("color", Art.ACCENT);
        FocusTimer.start(c, ID, title(s), System.currentTimeMillis() + len, len, color);
    }

    // A fresh set of four, keeping today's count and the last subject.
    static void begin(Context c) {
        JSONObject s = load(c);
        try {
            if (!today().equals(s.optString("day"))) s.put("day", today()).put("focused", 0);
            s.put("round", 1).put("phase", "focus");
        } catch (Exception ignored) {}
        run(c, s);
    }

    // The phase ended or was skipped: move on and start the next one.
    static void next(Context c) {
        JSONObject s = load(c);
        try {
            if (!today().equals(s.optString("day"))) s.put("day", today()).put("focused", 0);
            String phase = s.optString("phase", "focus");
            int round = s.optInt("round", 1);
            if ("focus".equals(phase)) {
                s.put("focused", s.optInt("focused", 0) + 1);
                s.put("phase", round >= ROUNDS ? "long" : "short");
            } else if ("short".equals(phase)) {
                s.put("round", round + 1).put("phase", "focus");
            } else {
                s.put("round", 1).put("phase", "focus");
            }
        } catch (Exception ignored) {}
        run(c, s);
    }

    // Minutes into the whole set of four (for the segmented progress bar), and its length.
    static final int CYCLE_MIN = 4 * 25 + 3 * 5 + 15;

    static int cycleDone(JSONObject s, long phaseLeft, long phaseTotal) {
        int round = Math.max(1, Math.min(ROUNDS, s.optInt("round", 1)));
        String phase = s.optString("phase", "focus");
        int before = (round - 1) * 30; // each earlier round: 25 focus + 5 break
        if (!"focus".equals(phase)) before += 25;
        int into = (int) ((phaseTotal - phaseLeft) / 60_000L);
        return Math.min(CYCLE_MIN, before + Math.max(0, into));
    }
}
