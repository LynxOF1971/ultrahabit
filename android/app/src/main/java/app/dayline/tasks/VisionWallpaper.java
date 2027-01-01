package app.dayline.tasks;

import android.app.WallpaperManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;

import java.io.File;
import java.util.Arrays;
import java.util.TimeZone;

/**
 * Vision board wallpaper (js/vision.js). The web app renders the next 14 days ahead (one
 * frame per day, each with that day's quote); this picks today's and sets it, so the quote
 * changes even while the app stays closed. Taken from UltraVision's Wallpaper.java.
 */
final class VisionWallpaper {
    static final String PREFS = "ultrahabit_vision";

    private VisionWallpaper() { }

    static File dir(Context c) { File d = new File(c.getFilesDir(), "vision-frames"); d.mkdirs(); return d; }
    static File newDir(Context c) { File d = new File(c.getFilesDir(), "vision-frames-new"); d.mkdirs(); return d; }
    static void clear(File d) { File[] f = d.listFiles(); if (f != null) for (File x : f) x.delete(); }

    /** Swap in the new frames only once all of them are written. */
    static synchronized void commit(Context c, String target) {
        File nd = newDir(c);
        File[] n = nd.listFiles();
        if (n == null || n.length == 0) return;
        File d = dir(c);
        clear(d);
        for (File f : n) f.renameTo(new File(d, f.getName()));
        c.getSharedPreferences(PREFS, 0).edit().putString("target", target).putBoolean("dirty", true).apply();
    }

    /** No frames left, so nothing (leaving the app, the daily job) changes the wallpaper any more. */
    static synchronized void off(Context c) {
        clear(newDir(c));
        clear(dir(c));
        c.getSharedPreferences(PREFS, 0).edit().putBoolean("dirty", false).apply();
    }

    /** Local day number, same formula as dayNumber() in js/vision/data.js. */
    static long today() { long now = System.currentTimeMillis(); return (now + TimeZone.getDefault().getOffset(now)) / 86_400_000L; }

    static synchronized boolean apply(Context c, boolean force) {
        SharedPreferences p = c.getSharedPreferences(PREFS, 0);
        long day = today();
        if (!force && !p.getBoolean("dirty", false) && p.getLong("applied", -1) == day) return true;
        File f = pick(c, day);
        if (f == null) return false;
        Bitmap b = BitmapFactory.decodeFile(f.getPath());
        if (b == null) return false;
        try {
            if (looksBlank(b)) return false; // never put up a broken (black) frame
            WallpaperManager wm = WallpaperManager.getInstance(c);
            String t = p.getString("target", "lock");
            int flags = "lock".equals(t) ? WallpaperManager.FLAG_LOCK : "home".equals(t) ? WallpaperManager.FLAG_SYSTEM : WallpaperManager.FLAG_LOCK | WallpaperManager.FLAG_SYSTEM;
            if (flags != WallpaperManager.FLAG_LOCK) wm.suggestDesiredDimensions(b.getWidth(), b.getHeight()); // ask launchers not to zoom it
            wm.setBitmap(b, null, true, flags);
            p.edit().putLong("applied", day).putBoolean("dirty", false).apply();
            return true;
        } catch (Exception e) {
            return false;
        } finally {
            b.recycle();
        }
    }

    /** Every board theme is coloured: a near-black corner means a broken frame. */
    static boolean looksBlank(Bitmap b) {
        int w = b.getWidth() - 3, h = b.getHeight() - 3;
        for (int[] p : new int[][]{{2, 2}, {w, 2}, {2, h}, {w, h}}) {
            int px = b.getPixel(p[0], p[1]);
            if (((px >> 16) & 255) + ((px >> 8) & 255) + (px & 255) < 12) return true; // JPEG makes pure black slightly noisy
        }
        return false;
    }

    /** Today's frame; if the app was closed for more than 14 days, cycle through the frames there are. */
    static File pick(Context c, long day) {
        File exact = new File(dir(c), day + ".jpg");
        if (exact.exists()) return exact;
        File[] all = dir(c).listFiles((d, n) -> n.endsWith(".jpg"));
        if (all == null || all.length == 0) return null;
        Arrays.sort(all, (a, b) -> Long.compare(num(a), num(b)));
        if (day < num(all[0])) return all[0];
        return all[(int) ((day - num(all[0])) % all.length)];
    }

    private static long num(File f) {
        try { return Long.parseLong(f.getName().replace(".jpg", "")); } catch (NumberFormatException e) { return 0; }
    }
}
