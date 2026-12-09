package __PKG__;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;

import androidx.core.content.ContextCompat;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;

import java.text.SimpleDateFormat;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Real step data from the phone's hardware step counter (Sensor.TYPE_STEP_COUNTER).
 * The sensor reports cumulative steps since the last reboot. We keep a per-day total by
 * adding the difference between consecutive readings. A 15-minute background job keeps
 * readings fresh even when the app is closed.
 */
final class StepStore {
    private static final String PREFS = "oneday_steps";

    private StepStore() {}

    static String dayKey(long millis) {
        // Locale.US keeps ASCII digits on every device language.
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new java.util.Date(millis));
    }

    static boolean available(Context ctx) {
        SensorManager sm = (SensorManager) ctx.getSystemService(Context.SENSOR_SERVICE);
        return sm != null && sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null;
    }

    static boolean hasPermission(Context ctx) {
        if (Build.VERSION.SDK_INT < 29) return true; // no runtime permission before Android 10
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACTIVITY_RECOGNITION)
                == PackageManager.PERMISSION_GRANTED;
    }

    static void schedule(Context ctx) {
        try {
            PeriodicWorkRequest req = new PeriodicWorkRequest.Builder(StepSyncWorker.class, 15, TimeUnit.MINUTES).build();
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(
                    "oneday_steps_sync", ExistingPeriodicWorkPolicy.KEEP, req);
        } catch (Exception ignored) {
            // Background sync is a bonus; foreground reads still work.
        }
    }

    /** Reads one value from the step counter sensor, or null if none arrives in time. */
    static Long readSensor(Context ctx, long timeoutMs) {
        SensorManager sm = (SensorManager) ctx.getSystemService(Context.SENSOR_SERVICE);
        if (sm == null) return null;
        Sensor sensor = sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        if (sensor == null) return null;

        final long[] value = { -1L };
        final CountDownLatch latch = new CountDownLatch(1);
        SensorEventListener listener = new SensorEventListener() {
            @Override
            public void onSensorChanged(SensorEvent event) {
                if (event != null && event.values != null && event.values.length > 0) {
                    value[0] = (long) event.values[0];
                    latch.countDown();
                }
            }

            @Override
            public void onAccuracyChanged(Sensor s, int accuracy) {}
        };

        HandlerThread thread = new HandlerThread("oneday-steps");
        thread.start();
        try {
            Handler handler = new Handler(thread.getLooper());
            boolean ok = sm.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_NORMAL, handler);
            if (!ok) return null;
            try {
                latch.await(timeoutMs, TimeUnit.MILLISECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        } finally {
            sm.unregisterListener(listener);
            thread.quitSafely();
        }
        return value[0] >= 0 ? Long.valueOf(value[0]) : null;
    }

    /** Adds the steps taken since the previous reading to today's total. */
    static synchronized void record(Context ctx, long current) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String day = dayKey(System.currentTimeMillis());
        long last = sp.getLong("last", -1L);
        String storedDay = sp.getString("day", day);
        long dayTotal = sp.getLong("dayTotal", 0L);

        long delta = 0L;
        if (last >= 0L) {
            // current < last means the phone rebooted and the counter restarted from zero.
            delta = current >= last ? current - last : current;
        }

        SharedPreferences.Editor ed = sp.edit();
        if (!storedDay.equals(day)) {
            ed.putLong("h_" + storedDay, dayTotal); // close the previous day
            dayTotal = 0L;
        }
        dayTotal += delta;
        ed.putString("day", day);
        ed.putLong("dayTotal", dayTotal);
        ed.putLong("last", current);
        ed.putLong("h_" + day, dayTotal);
        ed.commit();
    }

    static JSObject snapshot(Context ctx, boolean available, boolean granted) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String day = dayKey(System.currentTimeMillis());
        long today = day.equals(sp.getString("day", "")) ? sp.getLong("dayTotal", 0L) : 0L;

        JSObject out = new JSObject();
        out.put("available", available);
        out.put("granted", granted);
        out.put("today", today);

        TreeMap<String, Long> hist = new TreeMap<>();
        for (Map.Entry<String, ?> e : sp.getAll().entrySet()) {
            Object v = e.getValue();
            if (e.getKey().startsWith("h_") && v instanceof Long) {
                hist.put(e.getKey().substring(2), (Long) v);
            }
        }
        JSArray arr = new JSArray();
        int skip = Math.max(0, hist.size() - 30);
        int i = 0;
        for (Map.Entry<String, Long> e : hist.entrySet()) {
            if (i++ < skip) continue;
            JSObject row = new JSObject();
            row.put("day", e.getKey());
            row.put("steps", e.getValue().longValue());
            arr.put(row);
        }
        out.put("history", arr);
        return out;
    }
}
