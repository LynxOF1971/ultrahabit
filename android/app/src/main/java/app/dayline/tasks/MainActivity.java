package app.dayline.tasks;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    // A widget tap names the screen to open; WidgetPlugin.opened() hands it to the app once.
    static final String OPEN_ROUTE = "ultrahabit_open";

    static void keepRoute(android.content.Context c, Intent i) {
        String r = i == null ? null : i.getStringExtra(OPEN_ROUTE);
        if (r == null) return;
        c.getSharedPreferences(BaseWidget.PREFS, MODE_PRIVATE).edit().putString(OPEN_ROUTE, r).apply();
        i.removeExtra(OPEN_ROUTE);
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Lets the web app send today's progress to the home-screen widget.
        registerPlugin(WidgetPlugin.class);
        // Lets the app download and install a newer APK.
        registerPlugin(AppUpdatePlugin.class);
        // The task timer's live countdown notification.
        registerPlugin(FocusTimerPlugin.class);
        // Settings → Reels counter.
        registerPlugin(ReelsPlugin.class);
        // Habits → Vision board: sets the wallpaper.
        registerPlugin(VisionPlugin.class);
        super.onCreate(savedInstanceState);
        FocusTimer.opened(this, getIntent());
        PriorityTask.opened(this, getIntent());
        keepRoute(this, getIntent());
    }

    // While UltraHabit is on screen it draws its own island, so the one over other apps hides.
    @Override
    public void onResume() {
        super.onResume();
        TimerService.appVisible = true;
    }

    @Override
    public void onPause() {
        TimerService.appVisible = false;
        super.onPause();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        // Runs before the app comes back on screen, so js/timer.js sees the button press.
        FocusTimer.opened(this, intent);
        PriorityTask.opened(this, intent);
        keepRoute(this, intent);
        super.onNewIntent(intent);
    }
}
