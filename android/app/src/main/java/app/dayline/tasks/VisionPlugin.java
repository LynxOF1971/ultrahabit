package app.dayline.tasks;

import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.DisplayMetrics;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Vision board (js/vision.js): sets the wallpaper, saves and shares the picture, saves backups.
 * The web app hands over pre-rendered frames: beginFrames, addFrame × n, commitFrames.
 * The wallpaper changes when the user leaves the app (so the preview isn't interrupted)
 * and each new day (VisionJob).
 */
@CapacitorPlugin(name = "Vision")
public class VisionPlugin extends Plugin {

    /** The real screen size in pixels, so the wallpaper is pixel-exact.  → { w, h } */
    @PluginMethod
    public void screenSize(PluginCall call) {
        int w, h;
        if (Build.VERSION.SDK_INT >= 30) {
            Rect b = getActivity().getWindowManager().getMaximumWindowMetrics().getBounds();
            w = b.width();
            h = b.height();
        } else {
            DisplayMetrics m = new DisplayMetrics();
            getActivity().getWindowManager().getDefaultDisplay().getRealMetrics(m);
            w = m.widthPixels;
            h = m.heightPixels;
        }
        JSObject out = new JSObject();
        out.put("w", Math.min(w, h));
        out.put("h", Math.max(w, h));
        call.resolve(out);
    }

    @PluginMethod
    public void beginFrames(PluginCall call) {
        VisionWallpaper.clear(VisionWallpaper.newDir(getContext()));
        call.resolve();
    }

    /** { day: local day number, data: JPEG as base64 } */
    @PluginMethod
    public void addFrame(PluginCall call) {
        Long day = call.getLong("day");
        String data = call.getString("data");
        if (day == null || data == null) { call.reject("Missing day or data"); return; }
        try (FileOutputStream o = new FileOutputStream(new File(VisionWallpaper.newDir(getContext()), day + ".jpg"))) {
            o.write(Base64.decode(data, Base64.DEFAULT));
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not write the frame"); // disk full: the old wallpaper stays
        }
    }

    /** { target: "lock" | "home" | "both" } */
    @PluginMethod
    public void commitFrames(PluginCall call) {
        String t = call.getString("target", "lock");
        if (!"home".equals(t) && !"both".equals(t)) t = "lock";
        Context c = getContext().getApplicationContext();
        VisionWallpaper.commit(c, t);
        VisionJob.schedule(c);
        call.resolve();
    }

    /** The automatic wallpaper was turned off: stop changing it. The wallpaper that's up stays. */
    @PluginMethod
    public void stop(PluginCall call) {
        Context c = getContext().getApplicationContext();
        VisionJob.cancel(c);
        VisionWallpaper.off(c);
        call.resolve();
    }

    /** Put up the new board once the user leaves the app. */
    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        Context c = getContext().getApplicationContext();
        new Thread(() -> VisionWallpaper.apply(c, false)).start();
    }

    /** { data: PNG as base64 } → Pictures/UltraHabit */
    @PluginMethod
    public void saveImage(PluginCall call) {
        String data = call.getString("data");
        if (data == null) { call.reject("Missing data"); return; }
        Uri u = saveToMedia(Base64.decode(data, Base64.DEFAULT), "vision-board-" + System.currentTimeMillis() + ".png", "image/png", true);
        if (u != null) call.resolve(); else call.reject(Build.VERSION.SDK_INT < 29 ? "Saving needs Android 10 or newer" : "Could not save");
    }

    /** { data: PNG as base64 } → the share sheet */
    @PluginMethod
    public void shareImage(PluginCall call) {
        String data = call.getString("data");
        if (data == null) { call.reject("Missing data"); return; }
        try {
            File f = new File(getContext().getCacheDir(), "vision-board.png");
            try (FileOutputStream o = new FileOutputStream(f)) { o.write(Base64.decode(data, Base64.DEFAULT)); }
            Uri u = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent i = new Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().runOnUiThread(() -> getActivity().startActivity(Intent.createChooser(i, "Share")));
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not share");
        }
    }

    /** { text, name } → Downloads/UltraHabit */
    @PluginMethod
    public void saveText(PluginCall call) {
        String text = call.getString("text"), name = call.getString("name", "vision-board-backup.json");
        if (text == null) { call.reject("Missing text"); return; }
        Uri u = saveToMedia(text.getBytes(StandardCharsets.UTF_8), name.replaceAll("[^\\w.-]", "_"), "application/json", false);
        if (u != null) call.resolve(); else call.reject(Build.VERSION.SDK_INT < 29 ? "Saving needs Android 10 or newer" : "Could not save");
    }

    private Uri saveToMedia(byte[] data, String name, String mime, boolean image) {
        if (Build.VERSION.SDK_INT < 29) return null; // shortcut: Android 9 and older need the storage permission, not supported yet
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, (image ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOWNLOADS) + "/UltraHabit");
        Uri col = image ? MediaStore.Images.Media.EXTERNAL_CONTENT_URI : MediaStore.Downloads.EXTERNAL_CONTENT_URI;
        Uri u = getContext().getContentResolver().insert(col, v);
        if (u == null) return null;
        try (OutputStream o = getContext().getContentResolver().openOutputStream(u)) {
            o.write(data);
            return u;
        } catch (Exception e) {
            getContext().getContentResolver().delete(u, null, null);
            return null;
        }
    }
}
