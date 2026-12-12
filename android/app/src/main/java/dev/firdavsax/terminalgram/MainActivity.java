package dev.firdavsax.terminalgram;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(UpdaterPlugin.class); // in-app update (/update)
        super.onCreate(savedInstanceState);
    }
}
