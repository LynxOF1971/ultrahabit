package app.dayline.tasks;

import android.graphics.Bitmap;
import android.graphics.BlurMaskFilter;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.TextUtils;

// Painter for the glowing glass widgets: a dark squircle lit from the bottom edge
// in one colour, a thin bright rim, huge thin numbers and small labels.
// Every widget draws itself into one of these and shows it as a picture.
final class Art {
    static final int LIME = 0xFFB8F35A, TEAL = 0xFF2BB6A3, BLUE = 0xFF3B82F6, ORANGE = 0xFFF97316,
        GREEN = 0xFF4ADE80, NEON = 0xFF6CFF3F, WHITE = 0xFFECF3EE,
        MUTED = 0x8CECF3EE, FAINT = 0x52ECF3EE, SOFT = 0xD9ECF3EE;
    static final int PEARL = 0xFFE9EEEC;
    // The theme colour picked in the app's Settings (Pearl unless changed). Set by BaseWidget.load.
    static int ACCENT = PEARL;
    // Corner radius in dp: the phone's own widget corners (Android 12+), else 20 dp.
    static float CORNER_DP = 20;

    static void corners(android.content.Context ctx) {
        try {
            if (android.os.Build.VERSION.SDK_INT >= 31) {
                float px = ctx.getResources().getDimension(android.R.dimen.system_app_widget_background_radius);
                float d = ctx.getResources().getDisplayMetrics().density;
                if (px > 0) CORNER_DP = Math.max(12, Math.min(32, px / d));
            }
        } catch (Exception ignored) {}
    }

    static int parse(String hex, int fallback) {
        try {
            return hex == null || hex.isEmpty() ? fallback : Color.parseColor(hex);
        } catch (Exception e) {
            return fallback;
        }
    }

    static final Typeface THIN = Typeface.create("sans-serif-thin", Typeface.NORMAL);
    static final Typeface LIGHT = Typeface.create("sans-serif-light", Typeface.NORMAL);
    static final Typeface MEDIUM = Typeface.create("sans-serif-medium", Typeface.NORMAL);
    static final Typeface BOLD = Typeface.create("sans-serif", Typeface.BOLD);

    final Bitmap bmp;
    final Canvas c;
    final int w, h;
    final float dp;
    float radius;

    Art(int w, int h, float dp) {
        this.w = Math.max(1, w);
        this.h = Math.max(1, h);
        this.dp = dp;
        bmp = Bitmap.createBitmap(this.w, this.h, Bitmap.Config.ARGB_8888);
        c = new Canvas(bmp);
    }

    static int alpha(int color, float a) {
        return Color.argb(Math.round(Math.max(0, Math.min(1, a)) * 255), Color.red(color), Color.green(color), Color.blue(color));
    }

    Path rounded(float inset, float r) {
        Path p = new Path();
        p.addRoundRect(new RectF(inset, inset, w - inset, h - inset), r, r, Path.Direction.CW);
        return p;
    }

    // The tile: dark glass, light rising from the bottom, thin rim. strength 0..1.
    // Corners match the phone's other widgets.
    void card(int glow, float strength, int blob) {
        radius = Math.min(CORNER_DP * dp, Math.min(w, h) / 2f);
        Path shape = rounded(0, radius);
        Paint base = new Paint(Paint.ANTI_ALIAS_FLAG);
        base.setShader(new LinearGradient(0, 0, 0, h, 0xFF141716, 0xFF08090A, Shader.TileMode.CLAMP));
        c.drawPath(shape, base);

        c.save();
        c.clipPath(shape);
        // wide soft wash from below (an ellipse: scaled radial gradient)
        c.save();
        c.translate(w / 2f, h);
        c.scale(1f, 0.62f);
        Paint wash = new Paint(Paint.ANTI_ALIAS_FLAG);
        wash.setShader(new RadialGradient(0, 0, w * 0.75f,
            new int[] { alpha(glow, 0.95f * strength), alpha(glow, 0.45f * strength), alpha(glow, 0.08f * strength), alpha(glow, 0) },
            new float[] { 0f, 0.35f, 0.7f, 1f }, Shader.TileMode.CLAMP));
        c.drawRect(-w, -h * 2f, w, h, wash);
        c.restore();
        // bright strip at the very bottom
        float band = 34 * dp;
        Paint strip = new Paint();
        strip.setShader(new LinearGradient(0, h - band, 0, h,
            new int[] { alpha(glow, 0), alpha(glow, 0.55f * strength), alpha(0xFFFFFFFF, 0.55f * strength) },
            new float[] { 0f, 0.55f, 1f }, Shader.TileMode.CLAMP));
        c.drawRect(0, h - band, w, h, strip);
        if (blob != 0) {
            Paint b = new Paint(Paint.ANTI_ALIAS_FLAG);
            b.setShader(new RadialGradient(w * 0.75f, h * 0.18f, w * 0.45f, alpha(blob, 0.35f), alpha(blob, 0), Shader.TileMode.CLAMP));
            c.drawRect(0, 0, w, h, b);
        }
        c.restore();

        Paint rim = new Paint(Paint.ANTI_ALIAS_FLAG);
        rim.setStyle(Paint.Style.STROKE);
        rim.setStrokeWidth(1.2f * dp);
        rim.setShader(new LinearGradient(0, 0, 0, h,
            new int[] { 0x38FFFFFF, 0x0DFFFFFF, alpha(glow, 0.9f * strength) },
            new float[] { 0f, 0.5f, 1f }, Shader.TileMode.CLAMP));
        c.drawPath(rounded(0.6f * dp, radius - 0.6f * dp), rim);
    }

    TextPaint paint(float sizeDp, int color, Typeface tf) {
        TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        p.setTextSize(sizeDp * dp);
        p.setColor(color);
        p.setTypeface(tf);
        return p;
    }

    // Draws text with its baseline at y. align: -1 left, 0 centre, 1 right. Returns the width.
    float text(String s, float x, float y, float sizeDp, int color, Typeface tf, int align, float maxW) {
        TextPaint p = paint(sizeDp, color, tf);
        if (maxW > 0) s = TextUtils.ellipsize(s, p, maxW, TextUtils.TruncateAt.END).toString();
        float tw = p.measureText(s);
        float x0 = align < 0 ? x : align == 0 ? x - tw / 2 : x - tw;
        c.drawText(s, x0, y, p);
        return tw;
    }

    float text(String s, float x, float y, float sizeDp, int color, Typeface tf) {
        return text(s, x, y, sizeDp, color, tf, -1, 0);
    }

    float measure(String s, float sizeDp, Typeface tf) {
        return paint(sizeDp, 0, tf).measureText(s);
    }

    // Rounded label, right edge at xRight, top at yTop.
    void pill(String s, float xRight, float yTop, float sizeDp, int fg, int bg) {
        TextPaint p = paint(sizeDp, fg, MEDIUM);
        float tw = p.measureText(s), ph = sizeDp * dp * 2f, pw = tw + sizeDp * dp * 1.8f;
        Paint b = new Paint(Paint.ANTI_ALIAS_FLAG);
        b.setColor(bg);
        c.drawRoundRect(new RectF(xRight - pw, yTop, xRight, yTop + ph), ph / 2, ph / 2, b);
        Paint.FontMetrics fm = p.getFontMetrics();
        c.drawText(s, xRight - pw / 2 - tw / 2, yTop + ph / 2 - (fm.ascent + fm.descent) / 2, p);
    }

    // Wrapped text block (used by the quote). Returns its height.
    float block(String s, float x, float y, float width, float sizeDp, int color, Typeface tf, float lineMult, int maxLines) {
        TextPaint p = paint(sizeDp, color, tf);
        StaticLayout l = StaticLayout.Builder.obtain(s, 0, s.length(), p, Math.max(1, (int) width))
            .setLineSpacing(0, lineMult)
            .setMaxLines(maxLines)
            .setEllipsize(TextUtils.TruncateAt.END)
            .setAlignment(Layout.Alignment.ALIGN_NORMAL)
            .build();
        c.save();
        c.translate(x, y);
        l.draw(c);
        c.restore();
        return l.getHeight();
    }

    void glowStroke(Path path, int color, float widthDp, float blurDp) {
        Paint g = new Paint(Paint.ANTI_ALIAS_FLAG);
        g.setStyle(Paint.Style.STROKE);
        g.setStrokeCap(Paint.Cap.ROUND);
        g.setStrokeWidth(widthDp * dp * 2.2f);
        g.setColor(alpha(color, 0.7f));
        g.setMaskFilter(new BlurMaskFilter(blurDp * dp, BlurMaskFilter.Blur.NORMAL));
        c.drawPath(path, g);
        Paint s = new Paint(Paint.ANTI_ALIAS_FLAG);
        s.setStyle(Paint.Style.STROKE);
        s.setStrokeCap(Paint.Cap.ROUND);
        s.setStrokeWidth(widthDp * dp);
        s.setColor(color);
        c.drawPath(path, s);
    }

    void glowDot(float x, float y, float rDp, int color) {
        Paint halo = new Paint(Paint.ANTI_ALIAS_FLAG);
        halo.setColor(alpha(color, 0.8f));
        halo.setMaskFilter(new BlurMaskFilter(rDp * dp * 1.6f, BlurMaskFilter.Blur.NORMAL));
        c.drawCircle(x, y, rDp * dp * 1.5f, halo);
        Paint d = new Paint(Paint.ANTI_ALIAS_FLAG);
        d.setColor(color);
        c.drawCircle(x, y, rDp * dp, d);
    }

    void line(float x1, float y1, float x2, float y2, int color, float widthDp, boolean dashed) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeWidth(widthDp * dp);
        p.setColor(color);
        if (dashed) p.setPathEffect(new DashPathEffect(new float[] { 3 * dp, 3 * dp }, 0));
        c.drawLine(x1, y1, x2, y2, p);
    }

    // Shown when there's nothing to draw yet (signed out, no data).
    void message(String s) {
        text(s, w / 2f, h / 2f + 5 * dp, 13, MUTED, LIGHT, 0, w - 40 * dp);
    }

    // Smooth curve that never overshoots (monotone cubic), same as the app.
    static Path monotone(float[][] p) {
        int n = p.length;
        Path path = new Path();
        path.moveTo(p[0][0], p[0][1]);
        if (n < 2) return path;
        float[] dx = new float[n - 1], m = new float[n - 1], t = new float[n];
        for (int i = 0; i < n - 1; i++) {
            dx[i] = p[i + 1][0] - p[i][0];
            m[i] = (p[i + 1][1] - p[i][1]) / dx[i];
        }
        t[0] = m[0];
        for (int i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
        t[n - 1] = m[n - 2];
        for (int i = 0; i < n - 1; i++) {
            if (m[i] == 0) { t[i] = 0; t[i + 1] = 0; continue; }
            float a = t[i] / m[i], b = t[i + 1] / m[i], hh = a * a + b * b;
            if (hh > 9) {
                float k = (float) (3 / Math.sqrt(hh));
                t[i] = k * a * m[i];
                t[i + 1] = k * b * m[i];
            }
        }
        for (int i = 0; i < n - 1; i++) {
            float h3 = dx[i] / 3;
            path.cubicTo(p[i][0] + h3, p[i][1] + t[i] * h3, p[i + 1][0] - h3, p[i + 1][1] - t[i + 1] * h3, p[i + 1][0], p[i + 1][1]);
        }
        return path;
    }
}
