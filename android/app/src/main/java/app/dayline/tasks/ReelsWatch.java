package app.dayline.tasks;

import android.accessibilityservice.AccessibilityService;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Rect;
import android.os.Build;
import android.provider.Settings;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

// Reels counter. An accessibility service that only listens to Instagram, YouTube, Facebook
// and TikTok (see res/xml/reels_service.xml), and only to scrolling. Each swipe to a new
// full-screen reel or short adds one to today's count; every `limit` reels it warns you,
// and if you chose it, takes you back to the home screen. Nothing is read or sent anywhere:
// only the count is kept, on this phone. Settings → Reels counter turns it on (js/reels.js).
public class ReelsWatch extends AccessibilityService {
    static final String PREFS = "ultrahabit_reels";
    static final String CHANNEL = "ultrahabit-reels";
    static final int NOTE_ID = 8401;
    // View names used by the reels / shorts players.
    private static final Pattern REEL_VIEW = Pattern.compile("(?i)(clips|reel|short)");

    private final Map<String, Integer> lastIndex = new HashMap<>();
    private long lastCount = 0, lastEvent = 0, lastKick = 0;

    // Reels break: after the limit, reels are closed for `breakMin` minutes (when "leave" is on).
    static long breakUntil(Context c) {
        long u = prefs(c).getLong("breakUntil", 0);
        return u > System.currentTimeMillis() ? u : 0;
    }

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    // Today's count (0 on a new day).
    static int count(Context c) {
        SharedPreferences p = prefs(c);
        return today().equals(p.getString("day", "")) ? p.getInt("count", 0) : 0;
    }

    // Whether the user switched the service on in Android's accessibility settings.
    // Turns this service on in Android's settings directly. Only works when the app was given
    // WRITE_SECURE_SETTINGS once from a computer (adb pm grant); otherwise false.
    static boolean enableSelf(Context c) {
        if (c.checkSelfPermission("android.permission.WRITE_SECURE_SETTINGS") != android.content.pm.PackageManager.PERMISSION_GRANTED) return false;
        if (enabled(c)) return true;
        try {
            String me = new ComponentName(c, ReelsWatch.class).flattenToString();
            String list = Settings.Secure.getString(c.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
            String next = list == null || list.isEmpty() || "null".equals(list) ? me : list + ":" + me;
            Settings.Secure.putString(c.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES, next);
            Settings.Secure.putInt(c.getContentResolver(), Settings.Secure.ACCESSIBILITY_ENABLED, 1);
            return enabled(c);
        } catch (Exception e) {
            return false;
        }
    }

    static boolean enabled(Context c) {
        String list = Settings.Secure.getString(c.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        if (list == null) return false;
        String me = new ComponentName(c, ReelsWatch.class).flattenToString();
        String shortName = new ComponentName(c, ReelsWatch.class).flattenToShortString();
        for (String s : list.split(":")) if (s.equalsIgnoreCase(me) || s.equalsIgnoreCase(shortName)) return true;
        return false;
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent e) {
        if (e == null || e.getEventType() != AccessibilityEvent.TYPE_VIEW_SCROLLED) return;
        SharedPreferences p = prefs(this);
        if (!p.getBoolean("on", true)) return;
        String pkg = e.getPackageName() == null ? "" : e.getPackageName().toString();
        AccessibilityNodeInfo src = e.getSource();
        if (src == null) return;
        try {
            boolean tiktok = pkg.startsWith("com.zhiliaoapp") || pkg.startsWith("com.ss.android.ugc");
            if (!tiktok && !isReelView(src)) return;
            // only full-screen players (a feed of posts is not a reel)
            Rect r = new Rect();
            src.getBoundsInScreen(r);
            int screenH = getResources().getDisplayMetrics().heightPixels;
            if (r.height() < screenH * 0.6f) return;

            long now = System.currentTimeMillis();
            long until = breakUntil(this);
            if (until > 0) {
                // On a break: any reel sends you home again, and doesn't count.
                if (now - lastKick > 1500) {
                    lastKick = now;
                    performGlobalAction(GLOBAL_ACTION_HOME);
                    breakNote(until, true);
                }
                return;
            }
            String key = pkg + "/" + src.getViewIdResourceName();
            int index = e.getFromIndex();
            boolean counted = false;
            if (index >= 0) {
                Integer last = lastIndex.get(key);
                if (last == null || now - lastEvent > 10 * 60_000L) {
                    lastIndex.put(key, index); // first look at this player: start from here
                } else if (index != last) {
                    lastIndex.put(key, index);
                    counted = index > last; // swiping back to an earlier reel doesn't count
                }
            } else if (Build.VERSION.SDK_INT >= 28 && Math.abs(e.getScrollDeltaY()) > r.height() * 0.5f) {
                counted = e.getScrollDeltaY() > 0;
            }
            lastEvent = now;
            if (counted && now - lastCount > 600) {
                lastCount = now;
                add();
            }
        } finally {
            src.recycle();
        }
    }

    private boolean isReelView(AccessibilityNodeInfo node) {
        AccessibilityNodeInfo n = node;
        for (int i = 0; i < 4 && n != null; i++) {
            String id = n.getViewIdResourceName();
            if (id != null && REEL_VIEW.matcher(id).find()) {
                if (n != node) n.recycle();
                return true;
            }
            AccessibilityNodeInfo parent = n.getParent();
            if (n != node) n.recycle();
            n = parent;
        }
        if (n != null && n != node) n.recycle();
        return false;
    }

    private void add() {
        SharedPreferences p = prefs(this);
        String day = today();
        int c = day.equals(p.getString("day", "")) ? p.getInt("count", 0) + 1 : 1;
        int warned = day.equals(p.getString("day", "")) ? p.getInt("warned", 0) : 0;
        int limit = Math.max(1, p.getInt("limit", 10));
        p.edit().putString("day", day).putInt("count", c).putInt("warned", warned).apply();
        if (c >= limit && c - warned >= limit) {
            p.edit().putInt("warned", c).apply();
            if (p.getBoolean("leave", false)) {
                long until = System.currentTimeMillis() + Math.max(1, p.getInt("breakMin", 5)) * 60_000L;
                p.edit().putLong("breakUntil", until).apply();
                performGlobalAction(GLOBAL_ACTION_HOME);
                lastKick = System.currentTimeMillis();
                breakNote(until, false);
            } else {
                warn(c, limit);
            }
        }
    }

    private void warn(int c, int limit) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Reels warning", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("When you've watched your limit of reels");
            ch.enableVibration(true);
            ch.setVibrationPattern(new long[] { 0, 300, 150, 300 });
            nm.createNotificationChannel(ch);
        }
        String title = c + " reels watched 📵";
        String body = c == limit
            ? "That's your limit of " + limit + ". Put the phone down and do something that matters. Allah is always watching you."
            : "Another " + limit + " reels. Your time is precious: close the app now.";
        Notification.Builder b = (Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this))
            .setSmallIcon(R.drawable.ic_stat_dayline)
            .setColor(0xFFF97316)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setCategory(Notification.CATEGORY_REMINDER)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(FocusTimer.openApp(this, "open", 30));
        if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
        nm.notify(NOTE_ID, b.build());
    }

    // "Reels break · back at 3:42" (first time: why; later: you tried again).
    private void breakNote(long until, boolean again) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Reels warning", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("When you've watched your limit of reels");
            nm.createNotificationChannel(ch);
        }
        SharedPreferences p = prefs(this);
        int c = count(this), limit = Math.max(1, p.getInt("limit", 10));
        String at = java.text.DateFormat.getTimeInstance(java.text.DateFormat.SHORT).format(new Date(until));
        long mins = Math.max(1, (until - System.currentTimeMillis() + 59_999) / 60_000);
        String title = again ? "Still on a reels break ⏳" : c + " reels watched · break time 📵";
        String body = again
            ? "Reels open again at " + at + " (" + mins + " min). Do something else until then."
            : "Reels are closed for " + mins + " min, until " + at + ". Then you get " + limit + " more. Allah is always watching you.";
        Notification.Builder b = (Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this))
            .setSmallIcon(R.drawable.ic_stat_dayline)
            .setColor(0xFFF97316)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setOnlyAlertOnce(again)
            .setTimeoutAfter(Math.max(1000, until - System.currentTimeMillis()))
            .setCategory(Notification.CATEGORY_REMINDER)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(FocusTimer.openApp(this, "open", 30));
        if (!again) b.setWhen(until).setShowWhen(true).setUsesChronometer(true);
        if (!again && Build.VERSION.SDK_INT >= 24) b.setChronometerCountDown(true);
        if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
        nm.notify(NOTE_ID, b.build());
    }

    @Override
    public void onInterrupt() {}
}
