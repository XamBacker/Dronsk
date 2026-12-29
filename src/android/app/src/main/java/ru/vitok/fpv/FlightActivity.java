package ru.vitok.fpv;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.hardware.Sensor;
import android.hardware.input.InputManager;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.hardware.display.DisplayManager;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;
import android.view.Display;
import android.view.HapticFeedbackConstants;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.util.SparseBooleanArray;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;


public final class FlightActivity extends Activity
        implements SensorEventListener, DisplayManager.DisplayListener, InputManager.InputDeviceListener {
    private static final String INDEX = "file:///android_asset/index.html";
    private final HandlerThread motion = new HandlerThread("Head motion");
    private final float[] matrix = new float[9];
    private final float[] angles = new float[3];
    private final float[] gravity = new float[3];
    private volatile int rotation;
    private boolean tiltOnly;
    private boolean resumed, headTracking;
    private volatile boolean acceptsInput;
    private final SparseBooleanArray captured = new SparseBooleanArray();
    private long sampleTime;
    private SensorManager sensors;
    private DisplayManager displays;
    private WebView view;
    private InputManager devices;
    private int activePad = -1;
    private float padX, padY;
    private boolean padFrame, rightTrigger;
    private long lastTrigger;

    // The bridge reads this snapshot from WebView's JavaScript thread. The OS
    // can broadcast temperature or voltage changes without changing the icon.
    private volatile String batterySnapshot = "null";
    private final BroadcastReceiver batteryReceiver = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            if (resumed && Intent.ACTION_BATTERY_CHANGED.equals(intent.getAction())) {
                updateBattery(intent);
            }
        }
    };

    private void updateBattery(Intent intent) {
        String snapshot = "null";
        if (intent != null && intent.getBooleanExtra(BatteryManager.EXTRA_PRESENT, true)) {
            int level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
            int scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 0);
            int status = intent.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
            if (scale > 0 && level >= 0 && level <= scale) {
                int percent = Math.round(level * 100f / scale);
                boolean charging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
                        (status == BatteryManager.BATTERY_STATUS_FULL &&
                                intent.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0);
                snapshot = "[" + percent + "," + charging + "]";
            }
        }
        if (!snapshot.equals(batterySnapshot)) {
            batterySnapshot = snapshot;
            signal("dronskbattery");
        }
    }

    @Override @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        // The display manager may override this hint, including in battery
        // saver. Let WebView and sensors keep their native frame callbacks.
        WindowManager.LayoutParams rate = w.getAttributes();
        rate.preferredRefreshRate = 60f;
        w.setAttributes(rate);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams p = w.getAttributes();
            p.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(p);
        }
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }

        displays = getSystemService(DisplayManager.class);
        devices = getSystemService(InputManager.class);
        sensors = getSystemService(SensorManager.class);
        motion.start();

        view = new WebView(this);
        view.setBackgroundColor(0xff081b1e);
        view.setOverScrollMode(View.OVER_SCROLL_NEVER);
        view.setVerticalScrollBarEnabled(false);
        view.setHorizontalScrollBarEnabled(false);
        WebSettings web = view.getSettings();
        web.setJavaScriptEnabled(true);
        web.setDomStorageEnabled(true);
        web.setMediaPlaybackRequiresUserGesture(false);
        // Keep the bridge exclusive to bundled game content. Android's APK
        // assets remain accessible when general file access is disabled.
        web.setAllowFileAccess(false);
        web.setAllowContentAccess(false);
        web.setBlockNetworkLoads(true);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !INDEX.equals(r.getUrl().toString());
            }
        });
        view.addJavascriptInterface(new GameBridge(), "Android");
        setContentView(view);
        immersive();
        view.loadUrl(INDEX);
    }

    private void back() {
        view.evaluateJavascript("!!(window.DronGame && typeof DronGame.back==='function' && DronGame.back())",
                handled -> { if ("false".equals(handled)) finish(); });
    }

    private void signal(String name) {
        view.evaluateJavascript("window.dispatchEvent(new Event('" + name + "'))", null);
    }

    private static boolean shutter(KeyEvent event) {
        switch (event.getKeyCode()) {
            case KeyEvent.KEYCODE_VOLUME_UP:
            case KeyEvent.KEYCODE_VOLUME_DOWN:
                // Restrict volume-key emulation to external shutters.
                InputDevice device = event.getDevice();
                return device != null && Build.VERSION.SDK_INT >= 29 && device.isExternal();
            case KeyEvent.KEYCODE_CAMERA:
            case KeyEvent.KEYCODE_HEADSETHOOK:
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER:
            case KeyEvent.KEYCODE_SPACE:
                return true;
            default:
                return false;
        }
    }

    // WebView implementations differ in Gamepad API availability. Route input
    // through one source, at most one pair of axes per frame. Native values
    // are sent unchanged so browser and Android use the same response curve.
    private void updateStick(float x, float y) {
        if (x == padX && y == padY) return;
        padX = x;
        padY = y;
        if (padFrame) return;
        padFrame = true;
        view.postOnAnimation(() -> {
            padFrame = false;
            if (!resumed || !acceptsInput || !Float.isFinite(padX + padY)) return;
            view.evaluateJavascript("window.dispatchEvent(new CustomEvent('dronskstick',{detail:["
                    + padX + "," + padY + "]}))", null);
        });
    }

    private void clearStick() {
        activePad = -1;
        rightTrigger = false;
        updateStick(0, 0);
    }

    private void fireTrigger() {
        // Some controllers send both a key-down and a motion event for RT.
        long now = SystemClock.uptimeMillis();
        if (now - lastTrigger > 45) signal("dronskfire");
        lastTrigger = now;
    }

    @Override public boolean dispatchGenericMotionEvent(MotionEvent event) {
        if (!resumed || !acceptsInput || !event.isFromSource(InputDevice.SOURCE_JOYSTICK)
                || event.getActionMasked() != MotionEvent.ACTION_MOVE)
            return super.dispatchGenericMotionEvent(event);
        activePad = event.getDeviceId();
        float x = 0, y = 0;
        for (int i = 0; i < STICKS.length; i += 2) {
            float u = event.getAxisValue(STICKS[i]);
            float v = -event.getAxisValue(STICKS[i + 1]);
            if (u * u + v * v > x * x + y * y) { x = u; y = v; }
        }
        updateStick(x, y);
        boolean pressed = Math.max(event.getAxisValue(MotionEvent.AXIS_RTRIGGER),
                event.getAxisValue(MotionEvent.AXIS_GAS)) > .55f;
        if (pressed && !rightTrigger) fireTrigger();
        rightTrigger = pressed;
        return true;
    }

    private static final int[] STICKS = { MotionEvent.AXIS_X, MotionEvent.AXIS_Y,
            MotionEvent.AXIS_Z, MotionEvent.AXIS_RZ, MotionEvent.AXIS_RX, MotionEvent.AXIS_RY,
            MotionEvent.AXIS_HAT_X, MotionEvent.AXIS_HAT_Y };
    @Override public void onInputDeviceAdded(int id) {}
    @Override public void onInputDeviceChanged(int id) {}
    @Override public void onInputDeviceRemoved(int id) { if (id == activePad) clearStick(); }

    private static String padButton(int code) {
        switch (code) {
            case KeyEvent.KEYCODE_BUTTON_X:
            case KeyEvent.KEYCODE_BUTTON_A:
            case KeyEvent.KEYCODE_BUTTON_R1:
            case KeyEvent.KEYCODE_BUTTON_R2:
                return "dronskfire";
            case KeyEvent.KEYCODE_BUTTON_START:
            case KeyEvent.KEYCODE_BUTTON_SELECT:
                return "dronskmenu";
            case KeyEvent.KEYCODE_BUTTON_THUMBL:
            case KeyEvent.KEYCODE_BUTTON_THUMBR:
                return "dronskcenter";
            default:
                return null;
        }
    }

    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        final int code = event.getKeyCode();
        if (event.getAction() == KeyEvent.ACTION_UP && captured.get(code)) {
            captured.delete(code);
            return true;
        }
        String action = padButton(code);
        if (resumed && acceptsInput && event.getAction() == KeyEvent.ACTION_DOWN
                && (action != null || shutter(event))) {
            if (event.getRepeatCount() == 0) {
                captured.put(code, true);
                if (code == KeyEvent.KEYCODE_BUTTON_R2) fireTrigger();
                else signal(action != null ? action : "dronskfire");
            }
            return true;
        }
        return super.dispatchKeyEvent(event);
    }

    @Override @SuppressWarnings("deprecation")
    public void onBackPressed() {
        back();
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) immersive();
        else clearStick();
    }

    @SuppressWarnings("deprecation")
    private void immersive() {
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
            WindowInsetsController c = w.getInsetsController();
            if (c != null) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsets.Type.systemBars());
            }
        } else {
            w.getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
                    View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
                    View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN);
        }
    }

    @Override protected void onResume() {
        super.onResume();
        view.onResume();
        onDisplayChanged(Display.DEFAULT_DISPLAY);
        displays.registerDisplayListener(this, null);
        devices.registerInputDeviceListener(this, null);
        resumed = true;
        IntentFilter batteryFilter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
        updateBattery(Build.VERSION.SDK_INT >= 33
                ? registerReceiver(batteryReceiver, batteryFilter, Context.RECEIVER_NOT_EXPORTED)
                : registerReceiver(batteryReceiver, batteryFilter));
        if (headTracking) startTracking();
        signal("dronskresume");
    }

    private void startTracking() {
        // Prefer a gyro-based reference without magnetic disturbances.
        Handler handler = new Handler(motion.getLooper());
        for (int type : new int[]{Sensor.TYPE_GAME_ROTATION_VECTOR, Sensor.TYPE_ROTATION_VECTOR,
                Sensor.TYPE_GRAVITY, Sensor.TYPE_ACCELEROMETER}) {
            Sensor sensor = sensors.getDefaultSensor(type);
            if (sensor != null && sensors.registerListener(this, sensor, 10000, 0, handler)) break;
        }
    }

    private void stopTracking() {
        sensors.unregisterListener(this);
        synchronized (angles) { sampleTime = 0; }
    }

    @Override protected void onPause() {
        resumed = false;
        unregisterReceiver(batteryReceiver);
        stopTracking();
        displays.unregisterDisplayListener(this);
        devices.unregisterInputDeviceListener(this);
        clearStick();
        captured.clear();
        signal("dronskpause");
        view.onPause();
        super.onPause();
    }

    @Override protected void onDestroy() {
        motion.quitSafely();
        view.removeJavascriptInterface("Android");
        if (view.getParent() instanceof ViewGroup) ((ViewGroup) view.getParent()).removeView(view);
        view.destroy();
        super.onDestroy();
    }

    @Override @SuppressWarnings("deprecation")
    public void onDisplayChanged(int id) {
        // A 180° flip keeps the same width and height, so size changes alone
        // cannot tell which way the headset is holding the phone.
        rotation = getWindowManager().getDefaultDisplay().getRotation();
    }
    @Override public void onDisplayAdded(int id) {}
    @Override public void onDisplayRemoved(int id) {}
    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    @Override public void onSensorChanged(SensorEvent event) {
        int type = event.sensor.getType();
        boolean tilt = type == Sensor.TYPE_GRAVITY || type == Sensor.TYPE_ACCELEROMETER;
        if (!tilt) SensorManager.getRotationMatrixFromVector(matrix, event.values);
        synchronized (angles) {
            if (tilt) {
                float dt = sampleTime == 0 ? 0 : (event.timestamp - sampleTime) * 1e-9f;
                if (!HeadPose.fromGravity(event.values, gravity, dt,
                        type == Sensor.TYPE_ACCELEROMETER, rotation, angles)) return;
            } else {
                HeadPose.fromMatrix(matrix, rotation, angles);
            }
            tiltOnly = tilt;
            sampleTime = event.timestamp;
        }
    }

    public final class GameBridge {
        @JavascriptInterface public String battery() { return batterySnapshot; }

        @JavascriptInterface public void notifyPulse() {
            runOnUiThread(() -> {
                if (!resumed || isFinishing() || !view.hasWindowFocus() || !view.isShown()) return;
                // One pulse per card. Let Android suppress it when touch feedback
                // is disabled or unsupported. Never retry through the vibrator.
                view.performHapticFeedback(Build.VERSION.SDK_INT >= 30
                        ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.CONTEXT_CLICK);
            });
        }

        @JavascriptInterface public String pose() {
            float yaw, pitch, roll;
            boolean tilt;
            synchronized (angles) {
                if (sampleTime == 0 || SystemClock.elapsedRealtimeNanos() - sampleTime > 750000000L)
                    return "null";
                yaw = angles[0];
                pitch = angles[1];
                roll = angles[2];
                tilt = tiltOnly;
            }
            if (!Float.isFinite(yaw + pitch + roll)) return "null";
            return "[" + yaw + "," + pitch + "," + roll + (tilt ? ",1]" : ",0]");
        }

        @JavascriptInterface public void setHeadTracking(boolean enabled) {
            runOnUiThread(() -> {
                if (headTracking == enabled) return;
                headTracking = enabled;
                if (!resumed) return;
                if (enabled) startTracking();
                else stopTracking();
            });
        }

        @JavascriptInterface public boolean gamepadInput() { return true; }

        @JavascriptInterface public void setInputActive(boolean enabled) {
            acceptsInput = enabled;
            if (!enabled) runOnUiThread(FlightActivity.this::clearStick);
        }
    }
}
