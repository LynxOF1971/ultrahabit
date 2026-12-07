package app.dayline.tasks;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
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
        super.onCreate(savedInstanceState);
        FocusTimer.opened(this, getIntent());
        PriorityTask.opened(this, getIntent());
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
        super.onNewIntent(intent);
    }
}
