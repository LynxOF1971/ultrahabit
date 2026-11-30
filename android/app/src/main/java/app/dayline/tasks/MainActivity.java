package app.dayline.tasks;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Lets the web app send today's progress to the home-screen widget.
        registerPlugin(WidgetPlugin.class);
        // Lets the app download and install a newer APK.
        registerPlugin(AppUpdatePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
