package com.timba.poker;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Notificación fija del reloj con la app en segundo plano: el nivel y las
 * ciegas a la izquierda y, a la derecha y en grande, una cuenta atrás que
 * pinta Android solo (Chronometer de la vista propia), así no hace falta que
 * la app esté despierta. En pausa, el tiempo que queda, fijo. Al acabar cada nivel una alarma la cambia
 * por la del siguiente. Los tramos (nivel a nivel) los manda la app al irse a
 * segundo plano y se guardan aquí para que la alarma los encuentre.
 */
public class GameStatus extends BroadcastReceiver {

    private static final String PREFS = "timba_game_status";
    private static final String KEY = "segments";
    /**
     * Importancia normal (sale en el bloque principal, no en Silenciadas) pero
     * sin sonido ni vibración. Es un canal nuevo porque Android no deja cambiar
     * la importancia de uno ya creado; el antiguo (timba-reloj, importancia
     * baja) se borra.
     */
    private static final String CHANNEL = "timba-partida";
    private static final String OLD_CHANNEL = "timba-reloj";
    private static final int NOTIFICATION_ID = 7700;
    private static final int ALARM_ID = 7701;

    /** Ha acabado un nivel: se pasa al tramo siguiente */
    @Override
    public void onReceive(Context context, Intent intent) {
        post(context);
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void save(Context context, String segments) {
        prefs(context).edit().putString(KEY, segments).apply();
    }

    static void clear(Context context) {
        prefs(context).edit().remove(KEY).apply();
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms != null) alarms.cancel(alarmIntent(context));
        NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID);
    }

    /** Pinta el tramo que toca ahora (el primero que aún no ha acabado) y programa el cambio */
    static void post(Context context) {
        JSONArray segments;
        try {
            segments = new JSONArray(prefs(context).getString(KEY, "[]"));
        } catch (JSONException e) {
            return;
        }
        long now = System.currentTimeMillis();
        JSONObject current = null;
        for (int i = 0; i < segments.length(); i++) {
            JSONObject segment = segments.optJSONObject(i);
            if (segment == null) continue;
            long until = segment.optLong("until", 0);
            if (until == 0 || until > now) {
                current = segment;
                break;
            }
        }
        if (current == null) {
            clear(context);
            return;
        }

        ensureChannel(context);
        long until = current.optLong("until", 0);
        Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        PendingIntent content = PendingIntent.getActivity(
            context,
            NOTIFICATION_ID,
            open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        RemoteViews view = layout(context, current, until);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_timba)
            .setColor(0xFFE8B84A)
            // Por si el sistema no pinta la vista propia (y para la pantalla de bloqueo)
            .setContentTitle(current.optString("title"))
            .setContentText(current.optString("text"))
            .setStyle(new NotificationCompat.DecoratedCustomViewStyle())
            .setCustomContentView(view)
            .setCustomBigContentView(view)
            .setShowWhen(false)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(content);
        try {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, builder.build());
        } catch (SecurityException e) {
            // Sin permiso de notificaciones: no se enseña nada
            return;
        }
        if (until > 0) scheduleAt(context, until);
    }

    /** Vista propia: el tiempo grande y alineado con el nivel y las ciegas */
    private static RemoteViews layout(Context context, JSONObject segment, long until) {
        RemoteViews view = new RemoteViews(context.getPackageName(), R.layout.notification_game_status);
        view.setTextViewText(R.id.status_title, segment.optString("title"));
        view.setTextViewText(R.id.status_text, segment.optString("text"));
        if (until > 0) {
            // El Chronometer cuenta con el reloj de arranque, no con la hora del sistema
            long base = SystemClock.elapsedRealtime() + (until - System.currentTimeMillis());
            view.setChronometer(R.id.status_clock, base, null, true);
            view.setChronometerCountDown(R.id.status_clock, true);
            view.setViewVisibility(R.id.status_clock, View.VISIBLE);
            view.setViewVisibility(R.id.status_paused, View.GONE);
        } else {
            view.setViewVisibility(R.id.status_clock, View.GONE);
            String clock = segment.optString("clock", "");
            // Igual que el cronómetro de Android, que escribe 03:56 y no 3:56
            if (clock.matches("[0-9]:[0-9][0-9]")) clock = "0" + clock;
            view.setTextViewText(R.id.status_paused, clock.isEmpty() ? "En pausa" : clock);
            view.setViewVisibility(R.id.status_paused, View.VISIBLE);
        }
        return view;
    }

    private static PendingIntent alarmIntent(Context context) {
        Intent intent = new Intent(context, GameStatus.class);
        return PendingIntent.getBroadcast(
            context,
            ALARM_ID,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static void scheduleAt(Context context, long at) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        PendingIntent pending = alarmIntent(context);
        try {
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
        } catch (SecurityException e) {
            // Sin alarmas exactas: llega con algo de retraso, pero llega
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
        }
    }

    /** Canal sin sonido: la notificación solo informa, los avisos con sonido van aparte */
    private static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        if (manager.getNotificationChannel(OLD_CHANNEL) != null) manager.deleteNotificationChannel(OLD_CHANNEL);
        if (manager.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Reloj de la partida", NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription("Nivel, ciegas y tiempo que queda con la app en segundo plano");
        channel.setSound(null, null);
        channel.enableVibration(false);
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel);
    }
}
