package __PKG__;

import android.content.Context;

import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

/** Periodic background snapshot of the step counter (runs even when the app is closed). */
public class StepSyncWorker extends Worker {
    public StepSyncWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        try {
            if (StepStore.available(ctx) && StepStore.hasPermission(ctx)) {
                Long v = StepStore.readSensor(ctx, 4000);
                if (v != null) StepStore.record(ctx, v.longValue());
            }
        } catch (Exception ignored) {
            // Never fail the job; the next run retries.
        }
        return Result.success();
    }
}
