package app.dayline.tasks;

import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.view.DisplayCutout;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.WindowMetrics;

// Runs while a task timer counts down (started by FocusTimer.start).
//
//   • Posts the countdown notification again every second, so "24:31 left" is always live.
//   • While you're in other apps (or on the home screen) it draws the island: a black pill
//     around the selfie camera with the ring and the time. Tap it to open UltraHabit.
//     Needs "Display over other apps"; without it there's just the notification.
//   • At zero it shows "Time's up" (FocusTimer.finish) and stops.
public class TimerService extends Service {
    // True while UltraHabit is on screen (MainActivity), where the app draws its own island.
    static volatile boolean appVisible = false;
    // For the app's timer check (FocusTimerPlugin.health).
    static volatile boolean running = false;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private WindowManager wm;
    private IslandView island;
    private int ticks = 0;

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            update();
            handler.postDelayed(this, 1000 - System.currentTimeMillis() % 1000 + 5);
        }
    };

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (FocusTimer.prefs(this).getString("taskId", null) == null || FocusTimer.paused(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(FocusTimer.ID_LIVE, FocusTimer.live(this), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(FocusTimer.ID_LIVE, FocusTimer.live(this));
            }
        } catch (Exception e) {
            // The phone refused: remember why for the app, and fall back to a plain notification.
            FocusTimer.prefs(this).edit().putString("error", "service: " + e.getClass().getSimpleName() + " " + e.getMessage()).apply();
            try {
                getSystemService(NotificationManager.class).notify(FocusTimer.ID_LIVE, FocusTimer.live(this));
            } catch (Exception ignored) {}
        }
        running = true;
        handler.removeCallbacks(tick);
        handler.post(tick);
        return START_STICKY;
    }

    private void update() {
        SharedPreferences p = FocusTimer.prefs(this);
        long endAt = p.getLong("endAt", 0);
        if (p.getString("taskId", null) == null || p.getBoolean("paused", false)) {
            stopSelf();
            return;
        }
        // The Pomodoro widget's ring moves on every 15 seconds (its clock ticks by itself).
        if (++ticks % 15 == 0 && Pomodoro.active(this)) PomodoroWidget.refresh(this);
        long left = endAt - System.currentTimeMillis();
        if (left <= 0) {
            FocusTimer.finish(this); // posts "Time's up" and stops this service
            return;
        }
        getSystemService(NotificationManager.class).notify(FocusTimer.ID_LIVE, FocusTimer.live(this));

        boolean want = !appVisible && (Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(this));
        if (want && island == null) showIsland();
        if (!want && island != null) hideIsland();
        if (island != null) {
            int color = left <= 2 * 60 * 1000 ? 0xFFF97316 : p.getInt("color", FocusTimer.LIME);
            island.set(left, Math.max(1, p.getLong("duration", left)), color);
        }
    }

    private void showIsland() {
        try {
            wm = getSystemService(WindowManager.class);
            float d = getResources().getDisplayMetrics().density;
            int w = Math.round(150 * d), h = Math.round(36 * d);

            // Centre on the camera hole if there is one, else the middle of the status bar.
            int screenW = getResources().getDisplayMetrics().widthPixels;
            int cx = screenW / 2, cy = statusBarHeight() / 2;
            if (Build.VERSION.SDK_INT >= 30) {
                WindowMetrics m = wm.getCurrentWindowMetrics();
                screenW = m.getBounds().width();
                cx = screenW / 2;
                DisplayCutout dc = m.getWindowInsets().getDisplayCutout();
                if (dc != null) {
                    for (Rect b : dc.getBoundingRects()) {
                        if (b.top > 80 * d || b.width() > 200 * d) continue; // a hole or notch near the top (some phones report it a bit below the edge)
                        cx = b.centerX();
                        cy = b.centerY();
                        break;
                    }
                }
            }

            WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                w, h,
                Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                    | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                    | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT);
            lp.gravity = Gravity.TOP | Gravity.START;
            int margin = Math.round(8 * d);
            lp.x = Math.max(margin, Math.min(screenW - w - margin, cx - w / 2));
            lp.y = Math.max(0, cy - h / 2);
            if (Build.VERSION.SDK_INT >= 30) {
                lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
            } else if (Build.VERSION.SDK_INT >= 28) {
                lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            }

            island = new IslandView(this, d);
            island.setOnClickListener(v -> {
                Intent open = new Intent(this, MainActivity.class);
                open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                open.putExtra(FocusTimer.EXTRA, "open");
                startActivity(open);
            });
            wm.addView(island, lp);
        } catch (Exception e) {
            island = null; // permission gone or the phone refused: notification only
        }
    }

    private void hideIsland() {
        try {
            if (island != null && wm != null) wm.removeView(island);
        } catch (Exception ignored) {}
        island = null;
    }

    private int statusBarHeight() {
        int id = getResources().getIdentifier("status_bar_height", "dimen", "android");
        return id > 0 ? getResources().getDimensionPixelSize(id) : Math.round(24 * getResources().getDisplayMetrics().density);
    }

    @Override
    public void onDestroy() {
        running = false;
        handler.removeCallbacks(tick);
        hideIsland();
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    // The black pill: progress ring on the left, time on the right.
    static class IslandView extends View {
        private final float d;
        private final Paint bg = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint track = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint arc = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
        private long left = 0, total = 1;
        private int color = FocusTimer.LIME;

        IslandView(Context c, float d) {
            super(c);
            this.d = d;
            bg.setColor(0xFF000000);
            track.setStyle(Paint.Style.STROKE);
            track.setStrokeWidth(3.2f * d);
            arc.setStyle(Paint.Style.STROKE);
            arc.setStrokeWidth(3.2f * d);
            arc.setStrokeCap(Paint.Cap.ROUND);
            text.setTextSize(15 * d);
            text.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
            text.setTextAlign(Paint.Align.RIGHT);
            setContentDescription("UltraHabit timer");
        }

        void set(long left, long total, int color) {
            this.left = left;
            this.total = total;
            this.color = color;
            invalidate();
        }

        @Override
        protected void onDraw(Canvas c) {
            float w = getWidth(), h = getHeight();
            c.drawRoundRect(new RectF(0, 0, w, h), h / 2, h / 2, bg);
            float r = h * 0.3f, cx = h / 2 + 2 * d, cy = h / 2;
            track.setColor(Art.alpha(color, 0.22f));
            arc.setColor(color);
            RectF ring = new RectF(cx - r, cy - r, cx + r, cy + r);
            c.drawOval(ring, track);
            c.drawArc(ring, -90, 360f * left / total, false, arc);
            text.setColor(color);
            Paint.FontMetrics fm = text.getFontMetrics();
            c.drawText(FocusTimer.clock(left), w - h / 2 + 2 * d, cy - (fm.ascent + fm.descent) / 2, text);
        }
    }
}
