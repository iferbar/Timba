package com.timba.poker;

import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Puente con la app (src/lib/gameStatus.ts) para la notificación fija del reloj (GameStatus) */
@CapacitorPlugin(name = "GameStatus")
public class GameStatusPlugin extends Plugin {

    /** segments: [{ title, text, until? }] nivel a nivel; until = fin del nivel en ms (sin until: en pausa) */
    @PluginMethod
    public void show(PluginCall call) {
        JSArray segments = call.getArray("segments");
        if (segments == null) {
            call.reject("Faltan los tramos");
            return;
        }
        GameStatus.save(getContext(), segments.toString());
        GameStatus.post(getContext());
        call.resolve();
    }

    @PluginMethod
    public void hide(PluginCall call) {
        GameStatus.clear(getContext());
        call.resolve();
    }
}
