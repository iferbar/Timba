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
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Notificación fija del reloj con la app en segundo plano: el nivel, las
 * ciegas y una cuenta atrás que pinta Android solo (cronómetro), así no hace
 * falta que la app esté despierta. Al acabar cada nivel una alarma la cambia
 * por la del siguiente. Los tramos (nivel a nivel) los manda la app al irse a
 * segundo plano y se guardan aquí para que la alarma los encuentre.
 */
public class GameStatus extends BroadcastReceiver {

    private static final String PREFS = "timba_game_status";
    private static final String KEY = "segments";
    private static final String CHANNEL = "timba-reloj";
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
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_timba)
            .setColor(0xFFE8B84A)
            .setContentTitle(current.optString("title"))
            .setContentText(current.optString("text"))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(content);
        if (until > 0) {
            builder.setWhen(until).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true);
        } else {
            builder.setShowWhen(false);
        }
        try {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, builder.build());
        } catch (SecurityException e) {
            // Sin permiso de notificaciones: no se enseña nada
            return;
        }
        if (until > 0) scheduleAt(context, until);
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

    /** Canal silencioso: la notificación solo informa, los avisos con sonido van aparte */
    private static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null || manager.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Reloj de la partida", NotificationManager.IMPORTANCE_LOW);
        channel.setDescription("Nivel, ciegas y tiempo que queda con la app en segundo plano");
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel);
    }
}
