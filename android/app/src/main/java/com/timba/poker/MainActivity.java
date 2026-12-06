package com.timba.poker;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugins propios de la app: se registran antes de arrancar el puente
        registerPlugin(GameStatusPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
