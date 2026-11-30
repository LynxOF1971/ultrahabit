package app.dayline.tasks;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Resources;
import android.graphics.Typeface;
import java.util.Random;
import org.json.JSONObject;

// "Quote": a random quote in typewriter type on dark glass with a soft green light.
// Changes every 30 minutes; tap it for another. Quotes live in res/values/quotes.xml.
// Not in BaseWidget.ALL, so changing a task in the app doesn't swap the quote.
public class QuoteWidget extends BaseWidget {
    static final String ACTION_NEXT = "app.dayline.tasks.NEXT_QUOTE";
    private static final Random RANDOM = new Random();
    private String lastText = "", lastAuthor = "";

    @Override
    void paint(Context ctx, JSONObject s, String today, Art a) {
        float dp = a.dp, pad = 22 * dp;
        Resources r = ctx.getResources();
        String[] texts = r.getStringArray(R.array.quote_text);
        String[] authors = r.getStringArray(R.array.quote_author);
        int i = RANDOM.nextInt(texts.length);
        lastText = texts[i];
        lastAuthor = authors[i];
        a.card(Art.GREEN, 0.25f, Art.GREEN);
        a.text("quote", pad, pad + 10 * dp, 13, Art.MUTED, Art.LIGHT);
        a.text("tap for another", a.w - pad, pad + 10 * dp, 10, Art.FAINT, Art.LIGHT, 1, 0);
        float top = pad + 26 * dp, bottom = a.h - pad - 18 * dp;
        float size = a.h < 170 * dp ? 12.5f : 14f;
        int lines = Math.max(2, (int) ((bottom - top) / (size * 1.35f * dp)));
        a.block("«" + lastText + "»", pad, top, a.w - pad * 2, size, 0xD1ECF3EE, Typeface.MONOSPACE, 1.15f, lines);
        a.text("— " + lastAuthor, pad, a.h - pad + 2 * dp, 11, Art.GREEN, Art.MEDIUM, -1, a.w - pad * 2);
    }

    @Override
    String describe(JSONObject s, String today) {
        return "Quote: " + lastText + " by " + lastAuthor + ". Tap for another.";
    }

    @Override
    PendingIntent tapAction(Context ctx) {
        Intent next = new Intent(ctx, QuoteWidget.class).setAction(ACTION_NEXT);
        return PendingIntent.getBroadcast(ctx, 1, next, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        super.onReceive(ctx, intent);
        if (ACTION_NEXT.equals(intent.getAction())) {
            AppWidgetManager manager = AppWidgetManager.getInstance(ctx);
            onUpdate(ctx, manager, manager.getAppWidgetIds(new ComponentName(ctx, QuoteWidget.class)));
        }
    }
}
