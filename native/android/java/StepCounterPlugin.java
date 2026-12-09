package __PKG__;

import android.Manifest;
import android.content.Context;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
        name = "StepCounter",
        permissions = {
                @Permission(alias = "activity", strings = { Manifest.permission.ACTIVITY_RECOGNITION })
        }
)
public class StepCounterPlugin extends Plugin {

    @PluginMethod
    public void hasPermission(PluginCall call) {
        JSObject out = new JSObject();
        out.put("granted", StepStore.hasPermission(getContext()));
        call.resolve(out);
    }

    @PluginMethod
    public void askPermission(PluginCall call) {
        Context ctx = getContext();
        if (StepStore.hasPermission(ctx)) {
            StepStore.schedule(ctx);
            JSObject out = new JSObject();
            out.put("granted", true);
            call.resolve(out);
        } else {
            requestPermissionForAlias("activity", call, "onPermissionResult");
        }
    }

    @PermissionCallback
    private void onPermissionResult(PluginCall call) {
        Context ctx = getContext();
        boolean granted = StepStore.hasPermission(ctx);
        if (granted) StepStore.schedule(ctx);
        JSObject out = new JSObject();
        out.put("granted", granted);
        call.resolve(out);
    }

    @PluginMethod
    public void read(final PluginCall call) {
        final Context ctx = getContext().getApplicationContext();
        new Thread(new Runnable() {
            @Override
            public void run() {
                boolean avail = StepStore.available(ctx);
                boolean granted = StepStore.hasPermission(ctx);
                if (avail && granted) {
                    StepStore.schedule(ctx);
                    Long v = StepStore.readSensor(ctx, 2500);
                    if (v != null) StepStore.record(ctx, v.longValue());
                }
                call.resolve(StepStore.snapshot(ctx, avail, granted));
            }
        }).start();
    }
}
