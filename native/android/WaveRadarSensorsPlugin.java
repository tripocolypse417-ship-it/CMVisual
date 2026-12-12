package com.waveradar.app;

import android.content.Context;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.SystemClock;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.PluginMethod;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

@CapacitorPlugin(name = "WaveRadarSensors")
public class WaveRadarSensorsPlugin extends Plugin implements SensorEventListener {
  private SensorManager sensorManager;
  private final Map<Integer, float[]> latest = new HashMap<>();
  private final Map<Integer, Long> sensorTimestamps = new HashMap<>();
  private final Map<Integer, Long> sampleReceiptTimes = new HashMap<>();
  private final Map<Integer, Integer> sensorAccuracies = new HashMap<>();
  private long lastSensorTimestamp = 0L;
  private final Set<Integer> registeredSensorTypes = new HashSet<>();

  @Override
  public void load() {
    sensorManager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
    registerSensors();
  }

  private synchronized void registerSensors() {
    if (sensorManager == null) return;
    int[] types = new int[] {
      Sensor.TYPE_ACCELEROMETER,
      Sensor.TYPE_GYROSCOPE,
      Sensor.TYPE_MAGNETIC_FIELD,
      Sensor.TYPE_ROTATION_VECTOR,
      Sensor.TYPE_GRAVITY,
      Sensor.TYPE_PRESSURE,
      Sensor.TYPE_LIGHT,
      Sensor.TYPE_PROXIMITY
    };
    for (int type : types) {
      // Track registration per sensor. One successful registration must not
      // prevent a failed sensor from being retried after the app resumes.
      if (registeredSensorTypes.contains(type)) continue;
      Sensor sensor = sensorManager.getDefaultSensor(type);
      if (sensor != null && sensorManager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_GAME)) {
        registeredSensorTypes.add(type);
      }
    }
  }

  private synchronized void unregisterSensors() {
    if (sensorManager != null && !registeredSensorTypes.isEmpty()) {
      sensorManager.unregisterListener(this);
    }
    registeredSensorTypes.clear();
    // Clear only volatile caches, never persisted evidence.
    latest.clear();
    sensorTimestamps.clear();
    sampleReceiptTimes.clear();
    sensorAccuracies.clear();
    lastSensorTimestamp = 0L;
  }

  @Override
  public void handleOnPause() {
    unregisterSensors();
    super.handleOnPause();
  }

  @Override
  public void handleOnResume() {
    super.handleOnResume();
    registerSensors();
  }

  @Override
  public synchronized void onSensorChanged(SensorEvent event) {
    int type = event.sensor.getType();
    if (!registeredSensorTypes.contains(type)) return;
    long nowNs = SystemClock.elapsedRealtimeNanos();
    if (event.timestamp <= 0L || event.timestamp > nowNs ||
        event.timestamp <= sensorTimestamps.getOrDefault(type, 0L)) return;
    for (float value : event.values) {
      if (Float.isNaN(value) || Float.isInfinite(value)) return;
    }
    latest.put(type, event.values.clone());
    sensorTimestamps.put(type, event.timestamp);
    sensorAccuracies.put(type, event.accuracy);
    lastSensorTimestamp = System.currentTimeMillis();
    sampleReceiptTimes.put(type, lastSensorTimestamp);
  }

  @Override
  public synchronized void onAccuracyChanged(Sensor sensor, int accuracy) {
    if (sensor != null) sensorAccuracies.put(sensor.getType(), accuracy);
  }

  @Override
  public void handleOnDestroy() {
    unregisterSensors();
    super.handleOnDestroy();
  }

  @PluginMethod
  public void getCapabilities(com.getcapacitor.PluginCall call) {
    call.resolve(buildCapabilities());
  }

  @PluginMethod
  public synchronized void getSnapshot(com.getcapacitor.PluginCall call) {
    JSObject out = buildCapabilities();
    JSObject measurements = new JSObject();
    addMeasurement(measurements, Sensor.TYPE_ACCELEROMETER, "accelerometer");
    addMeasurement(measurements, Sensor.TYPE_GYROSCOPE, "gyroscope");
    addMeasurement(measurements, Sensor.TYPE_MAGNETIC_FIELD, "magnetometer");
    addMeasurement(measurements, Sensor.TYPE_ROTATION_VECTOR, "rotationVector");
    addMeasurement(measurements, Sensor.TYPE_GRAVITY, "gravity");
    addMeasurement(measurements, Sensor.TYPE_PRESSURE, "barometer");
    addMeasurement(measurements, Sensor.TYPE_LIGHT, "ambientLight");
    addMeasurement(measurements, Sensor.TYPE_PROXIMITY, "proximity");
    out.put("measurements", measurements);
    out.put("lastSensorAt", lastSensorTimestamp == 0L ? null : lastSensorTimestamp);
    out.put("evidenceClass", measurements.length() > 0 ? "MEASURED" : "UNAVAILABLE");
    out.put("provenance", "Android SensorManager");
    call.resolve(out);
  }

  private void addMeasurement(JSObject target, int type, String name) {
    float[] v = latest.get(type);
    if (v == null || !registeredSensorTypes.contains(type)) return;
    JSObject item = new JSObject();
    long sensorElapsedNs = sensorTimestamps.getOrDefault(type, 0L);
    long ageMs = sensorElapsedNs > 0L
      ? Math.max(0L, (SystemClock.elapsedRealtimeNanos() - sensorElapsedNs) / 1000000L)
      : 0L;
    item.put("values", toArray(v));
    // SensorEvent.timestamp uses the elapsed-realtime clock (nanoseconds since boot),
    // not Unix epoch time. Keep it intact and label the wall-clock conversion as an estimate.
    if (sensorElapsedNs <= 0L || sensorElapsedNs > SystemClock.elapsedRealtimeNanos()) return;
    // Conservative live snapshot freshness policy; historical evidence is separate.
    if (ageMs > 2000L) return;
    long receiptAt = sampleReceiptTimes.getOrDefault(type, 0L);
    item.put("sourceTimestampNs", sensorElapsedNs);
    item.put("sourceClockDomain", "ANDROID_ELAPSED_REALTIME_NANOS");
    item.put("timestampEstimateMs", Math.max(0L, System.currentTimeMillis() - ageMs));
    item.put("timestampEstimateMethod", "receipt_wall_clock_minus_elapsed_age");
    item.put("timestamp", Math.max(0L, System.currentTimeMillis() - ageMs)); // Legacy compatibility; estimate only.
    item.put("sampleReceivedAt", receiptAt == 0L ? org.json.JSONObject.NULL : receiptAt);
    item.put("ageMs", ageMs);
    item.put("sampleAgeMs", ageMs);
    item.put("sensorType", type);
    item.put("accuracy", sensorAccuracies.getOrDefault(type, SensorManager.SENSOR_STATUS_UNRELIABLE));
    target.put(name, item);
  }

  private org.json.JSONArray toArray(float[] values) {
    org.json.JSONArray a = new org.json.JSONArray();
    for (float v : values) {
      try {
        a.put(v);
      } catch (org.json.JSONException ignored) {
        // Skip a value only if JSON encoding rejects it.
      }
    }
    return a;
  }

  private synchronized JSObject buildCapabilities() {
    JSObject o = new JSObject();
    o.put("nativeBridgeVersion", "android-sensors-v1");
    o.put("androidSensorManager", sensorManager != null);
    o.put("androidGnss", getContext().getPackageManager().hasSystemFeature(PackageManager.FEATURE_LOCATION_GPS));
    o.put("androidWifiRtt", hasWifiRtt());
    o.put("uwb", hasFeature("android.hardware.uwb"));
    o.put("camera", hasFeature(PackageManager.FEATURE_CAMERA_ANY));
    // Installation visibility is not proof of a supported or tracking AR session.
    String arServiceState = "NOT_VISIBLE_OR_NOT_INSTALLED";
    try {
      android.content.pm.ApplicationInfo info = getContext().getPackageManager()
        .getApplicationInfo("com.google.ar.core", 0);
      arServiceState = info.enabled ? "INSTALLED_ENABLED" : "INSTALLED_DISABLED";
    } catch (PackageManager.NameNotFoundException ignored) {
      // Android package visibility can hide an installed service.
    } catch (SecurityException ignored) {
      arServiceState = "QUERY_DENIED";
    }
    o.put("arcoreServiceState", arServiceState);
    o.put("cameraPermissionGranted", androidx.core.content.ContextCompat.checkSelfPermission(
      getContext(), android.Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED);
    String runtimeState = "UNKNOWN";
    try {
      runtimeState = com.google.ar.core.ArCoreApk.getInstance()
        .checkAvailability(getContext()).name();
    } catch (RuntimeException | LinkageError ignored) {
      runtimeState = "PROBE_FAILED";
    }
    o.put("arcoreRuntimeCompatibility", runtimeState);
    o.put("spatialAccuracyValidated", false);
    o.put("nativeSpatialPose", false);
    o.put("nativeSpatialPoseState", "SESSION_NOT_IMPLEMENTED");
    o.put("arcoreDepth", false);
    o.put("arcoreRawDepth", false);
    o.put("thermal", false);
    o.put("mmwave", false);
    o.put("externalPhysiology", false);
    o.put("sensorCount", sensorManager == null ? 0 : sensorManager.getSensorList(Sensor.TYPE_ALL).size());
    o.put("registeredSensorCount", registeredSensorTypes.size());
    JSObject sensorRegistration = new JSObject();
    addSensorRegistration(sensorRegistration, Sensor.TYPE_ACCELEROMETER, "accelerometer");
    addSensorRegistration(sensorRegistration, Sensor.TYPE_GYROSCOPE, "gyroscope");
    addSensorRegistration(sensorRegistration, Sensor.TYPE_MAGNETIC_FIELD, "magnetometer");
    addSensorRegistration(sensorRegistration, Sensor.TYPE_ROTATION_VECTOR, "rotationVector");
    addSensorRegistration(sensorRegistration, Sensor.TYPE_GRAVITY, "gravity");
    addSensorRegistration(sensorRegistration, Sensor.TYPE_PRESSURE, "barometer");
    addSensorRegistration(sensorRegistration, Sensor.TYPE_LIGHT, "ambientLight");
    addSensorRegistration(sensorRegistration, Sensor.TYPE_PROXIMITY, "proximity");
    o.put("sensorRegistration", sensorRegistration);
    return o;
  }

  private void addSensorRegistration(JSObject target, int type, String name) {
    Sensor sensor = sensorManager == null ? null : sensorManager.getDefaultSensor(type);
    JSObject status = new JSObject();
    status.put("supported", sensor != null);
    status.put("registered", registeredSensorTypes.contains(type));
    // A prior sample may be stale; this flag indicates history only, not freshness.
    status.put("hasSampleHistory", latest.containsKey(type));
    long sourceTimestampNs = sensorTimestamps.getOrDefault(type, 0L);
    long sampleAgeMs = sourceTimestampNs > 0L
      ? Math.max(0L, (SystemClock.elapsedRealtimeNanos() - sourceTimestampNs) / 1000000L)
      : -1L;
    status.put("sampleAgeMs", sampleAgeMs);
    long receivedAt = sampleReceiptTimes.getOrDefault(type, 0L);
    status.put("sampleReceivedAt", receivedAt == 0L ? org.json.JSONObject.NULL : receivedAt);
    target.put(name, status);
  }

  private boolean hasWifiRtt() {
    return hasFeature("android.hardware.wifi.rtt");
  }

  private boolean hasFeature(String feature) {
    return getContext().getPackageManager().hasSystemFeature(feature);
  }
}