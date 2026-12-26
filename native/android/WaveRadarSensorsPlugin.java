package com.waveradar.app;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.SystemClock;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.PluginMethod;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

@CapacitorPlugin(name = "WaveRadarSensors", permissions = {
  @Permission(alias = "wifiState", strings = { Manifest.permission.ACCESS_WIFI_STATE })
})
public class WaveRadarSensorsPlugin extends Plugin implements SensorEventListener {
  private SensorManager sensorManager;
  private WifiManager wifiManager;
  private final Map<Integer, float[]> latest = new HashMap<>();
  private final Map<Integer, Long> sensorTimestamps = new HashMap<>();
  private final Map<Integer, Long> sampleReceiptTimes = new HashMap<>();
  private final Map<Integer, Integer> sensorAccuracies = new HashMap<>();
  private long lastSensorTimestamp = 0L;
  private final Set<Integer> registeredSensorTypes = new HashSet<>();

  @Override
  public void load() {
    sensorManager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
    wifiManager = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
    registerSensors();
  }

  private void registerSensors() {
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

  private void unregisterSensors() {
    if (sensorManager != null && !registeredSensorTypes.isEmpty()) {
      sensorManager.unregisterListener(this);
    }
    registeredSensorTypes.clear();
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
  public void onSensorChanged(SensorEvent event) {
    int type = event.sensor.getType();
    latest.put(type, event.values.clone());
    sensorTimestamps.put(type, event.timestamp);
    sensorAccuracies.put(type, event.accuracy);
    lastSensorTimestamp = System.currentTimeMillis();
    sampleReceiptTimes.put(type, lastSensorTimestamp);
  }

  @Override
  public void onAccuracyChanged(Sensor sensor, int accuracy) {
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
  public void getSnapshot(com.getcapacitor.PluginCall call) {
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
    addWifiLinkMeasurement(measurements);
    out.put("measurements", measurements);
    out.put("lastSensorAt", lastSensorTimestamp == 0L ? null : lastSensorTimestamp);
    out.put("evidenceClass", "MEASURED");
    out.put("provenance", "Android SensorManager");
    call.resolve(out);
  }

  private void addMeasurement(JSObject target, int type, String name) {
    float[] v = latest.get(type);
    if (v == null) return;
    JSObject item = new JSObject();
    long sensorElapsedNs = sensorTimestamps.getOrDefault(type, 0L);
    long ageMs = sensorElapsedNs > 0L
      ? Math.max(0L, (SystemClock.elapsedRealtimeNanos() - sensorElapsedNs) / 1000000L)
      : 0L;
    item.put("values", toArray(v));
    // SensorEvent.timestamp uses the elapsed-realtime clock (nanoseconds since boot),
    // not Unix epoch time. Keep it intact and label the wall-clock conversion as an estimate.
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

  private JSObject buildCapabilities() {
    JSObject o = new JSObject();
    o.put("nativeBridgeVersion", "android-sensors-v1");
    o.put("androidSensorManager", sensorManager != null);
    o.put("androidGnss", getContext().getPackageManager().hasSystemFeature(PackageManager.FEATURE_LOCATION_GPS));
    o.put("androidWifiRtt", hasWifiRtt());
    o.put("wifiLinkMetrics", wifiManager != null);
    o.put("wifiCsiCapture", "NOT_EXPOSED_BY_CURRENT_ADAPTER");
    o.put("uwb", hasFeature("android.hardware.uwb"));
    o.put("camera", hasFeature(PackageManager.FEATURE_CAMERA_ANY));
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

  /**
   * Records only the phone's current Wi-Fi link diagnostics. RSSI, frequency,
   * and link speed describe the phone-to-access-point link; they are NOT target
   * range, human detection, CSI, or through-wall measurements.
   */
  private void addWifiLinkMeasurement(JSObject target) {
    if (wifiManager == null) return;
    try {
      if (!wifiManager.isWifiEnabled()) return;
      WifiInfo info = wifiManager.getConnectionInfo();
      if (info == null) return;
      JSObject item = new JSObject();
      boolean hasValue = false;
      int rssi = info.getRssi();
      int frequency = info.getFrequency();
      int linkSpeed = info.getLinkSpeed();
      if (rssi > -127 && rssi < 0) { item.put("rssiDbm", rssi); hasValue = true; }
      if (frequency > 0) { item.put("frequencyMhz", frequency); hasValue = true; }
      if (linkSpeed > 0) { item.put("linkSpeedMbps", linkSpeed); hasValue = true; }
      if (!hasValue) return;
      long now = System.currentTimeMillis();
      item.put("timestamp", now);
      item.put("sampleReceivedAt", now);
      item.put("source", "Android WifiManager current association");
      item.put("sourceClockDomain", "UNIX_EPOCH_MILLISECONDS");
      item.put("evidenceClass", "MEASURED");
      item.put("measurementScope", "CURRENT_LINK_QUALITY_NOT_TARGET_RANGE_OR_CSI");
      target.put("wifiLink", item);
    } catch (RuntimeException unavailable) {
      // Wi-Fi may be disabled, disconnected, permission-restricted, or OEM-limited.
      // Absence is retained as unavailable; no synthetic sample is substituted.
    }
  }

  private boolean hasWifiRtt() {
    return hasFeature("android.hardware.wifi.rtt");
  }

  private boolean hasFeature(String feature) {
    return getContext().getPackageManager().hasSystemFeature(feature);
  }
}