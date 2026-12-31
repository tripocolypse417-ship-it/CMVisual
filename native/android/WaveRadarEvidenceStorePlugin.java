package com.waveradar.app;

import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * App-private, append-only local evidence journal.
 * No network transmission or destructive API is exposed.
 * Payload encryption, backup/export policy and retention controls are separate gates.
 */
@CapacitorPlugin(name = "WaveRadarEvidenceStore")
public class WaveRadarEvidenceStorePlugin extends Plugin {
  private EvidenceDb database;
  private static final int MAX_BATCH = 500;
  private static final int MAX_EVENT_BYTES = 65536;
  private static final int MAX_SNAPSHOT_BYTES = 20 * 1024 * 1024;
  private static final int MAX_PAGE = 500;
  private static final String KEY_ALIAS = "waveradar_evidence_payload_v1";
  private static final String ENCRYPTED_PREFIX = "wrenc:v1:";

  @Override
  public void load() {
    database = new EvidenceDb(getContext().getApplicationContext());
  }

  @PluginMethod
  public void appendEvents(PluginCall call) {
    JSArray events = call.getArray("events");
    if (events == null || events.length() == 0 || events.length() > MAX_BATCH) {
      call.reject("events must contain between 1 and " + MAX_BATCH + " records");
      return;
    }
    SQLiteDatabase db = database.getWritableDatabase();
    int inserted = 0;
    int duplicates = 0;
    JSArray collisions = new JSArray();
    JSArray invalid = new JSArray();
    db.beginTransaction();
    try {
      for (int i = 0; i < events.length(); i++) {
        JSONObject event = events.optJSONObject(i);
        if (event == null) {
          invalid.put(i);
          continue;
        }
        if (!(event.opt("eventId") instanceof String) || !(event.opt("incidentId") instanceof String)
          || !validOptionalLong(event, "capturedAt") || !validOptionalLong(event, "receivedAt")
          || !validOptionalString(event, "clockDomain")) {
          invalid.put(i);
          continue;
        }
        String rawEventId = event.optString("eventId", "");
        String rawIncidentId = event.optString("incidentId", "");
        String eventId = rawEventId.trim();
        String incidentId = rawIncidentId.trim();
        if (eventId.isEmpty() || incidentId.isEmpty()
          || !eventId.equals(rawEventId) || !incidentId.equals(rawIncidentId)) {
          invalid.put(i);
          continue;
        }
        String encoded = event.toString();
        if (encoded.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > MAX_EVENT_BYTES) {
          invalid.put(i);
          continue;
        }
        Cursor existing = db.query("evidence_events", new String[]{"event_id", "incident_id", "captured_at", "received_at", "clock_domain", "event_json"}, "event_id = ?", new String[]{eventId}, null, null, null, "1");
        boolean exists = false;
        boolean priorMetadataValid = false;
        String prior = null;
        try {
          if (existing.moveToFirst()) {
            exists = true;
            prior = decryptPayload(getContext(), existing.getString(5));
            priorMetadataValid = metadataMatches(event, existing, 0, 1, 2, 3, 4);
          }
        } finally {
          existing.close();
        }
        if (exists) {
          if (encoded.equals(prior) && priorMetadataValid) duplicates++;
          else collisions.put(eventId);
          continue;
        }
        android.content.ContentValues values = new android.content.ContentValues();
        values.put("event_id", eventId);
        values.put("incident_id", incidentId);
        values.put("captured_at", event.isNull("capturedAt") ? null : event.optLong("capturedAt"));
        values.put("received_at", event.isNull("receivedAt") ? null : event.optLong("receivedAt"));
        values.put("clock_domain", event.optString("clockDomain", null));
        values.put("event_json", encryptPayload(getContext(), encoded));
        db.insertOrThrow("evidence_events", null, values);
        inserted++;
      }
      db.setTransactionSuccessful();
    } catch (Exception error) {
      call.reject("Evidence batch was not committed: " + error.getMessage());
      return;
    } finally {
      db.endTransaction();
    }
    JSObject result = new JSObject();
    result.put("inserted", inserted);
    result.put("duplicates", duplicates);
    result.put("collisions", collisions);
    result.put("invalidIndexes", invalid);
    result.put("storage", "ANDROID_APP_PRIVATE_SQLITE");
    result.put("durability", "LOCAL_DATABASE_COMMIT");
    result.put("networkTransfer", false);
    call.resolve(result);
  }

  @PluginMethod
  public void readEvents(PluginCall call) {
    String incidentId = call.getString("incidentId");
    if (incidentId == null || incidentId.trim().isEmpty()) {
      call.reject("incidentId is required");
      return;
    }
    long afterSequence = Math.max(0L, call.getData().optLong("afterSequence", 0L));
    int limit = Math.max(1, Math.min(MAX_PAGE, call.getData().optInt("limit", 100)));
    JSArray output = new JSArray();
    SQLiteDatabase db = database.getReadableDatabase();
    Cursor cursor = db.query("evidence_events", new String[]{"row_id", "event_id", "incident_id", "captured_at", "received_at", "clock_domain", "event_json"},
      "incident_id = ? AND row_id > ?", new String[]{incidentId, String.valueOf(afterSequence)},
      null, null, "row_id ASC", String.valueOf(limit));
    long nextSequence = afterSequence;
    try {
      while (cursor.moveToNext()) {
        nextSequence = cursor.getLong(0);
        JSONObject event = new JSONObject(decryptPayload(getContext(), cursor.getString(6)));
        if (!metadataMatches(event, cursor, 1, 2, 3, 4, 5)) {
          call.reject("EVIDENCE_METADATA_MISMATCH: plaintext index metadata does not match authenticated event payload");
          return;
        }
        output.put(new JSObject(event.toString()));
      }
    } catch (Exception error) {
      call.reject("Could not read evidence journal: " + error.getMessage());
      return;
    } finally {
      cursor.close();
    }
    JSObject result = new JSObject();
    result.put("events", output);
    result.put("nextSequence", nextSequence);
    result.put("limit", limit);
    result.put("storage", "ANDROID_APP_PRIVATE_SQLITE");
    call.resolve(result);
  }

  @PluginMethod
  public void listIncidents(PluginCall call) {
    JSArray incidents = new JSArray();
    SQLiteDatabase db = database.getReadableDatabase();
    Cursor cursor = db.rawQuery(
      "SELECT incident_id, COUNT(*), MAX(row_id), MIN(captured_at), MAX(captured_at) " +
      "FROM evidence_events GROUP BY incident_id ORDER BY MAX(row_id) DESC LIMIT 100", null);
    try {
      while (cursor.moveToNext()) {
        JSObject item = new JSObject();
        item.put("incidentId", cursor.getString(0));
        item.put("eventCount", cursor.getLong(1));
        item.put("latestSequence", cursor.getLong(2));
        item.put("firstCapturedAt", cursor.isNull(3) ? org.json.JSONObject.NULL : cursor.getLong(3));
        item.put("lastCapturedAt", cursor.isNull(4) ? org.json.JSONObject.NULL : cursor.getLong(4));
        incidents.put(item);
      }
    } finally {
      cursor.close();
    }
    JSObject result = new JSObject();
    result.put("incidents", incidents);
    result.put("metadataIntegrity", "UNVERIFIED_UNTIL_EVENT_READ");
    result.put("storage", "ANDROID_APP_PRIVATE_SQLITE");
    call.resolve(result);
  }

  @PluginMethod
  public void storeTwinSnapshot(PluginCall call) {
    JSONObject snapshot = call.getObject("snapshot");
    String validationError = validateSnapshotForPersistence(snapshot);
    if (validationError != null) {
      call.reject("SNAPSHOT_PERSISTENCE_BLOCKED: " + validationError);
      return;
    }
    String snapshotJson = snapshot.toString();
    if (snapshotJson.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > MAX_SNAPSHOT_BYTES) {
      call.reject("SNAPSHOT_TOO_LARGE");
      return;
    }
    final String hash;
    final String encrypted;
    try {
      hash = sha256(snapshotJson);
      encrypted = encryptPayload(getContext(), snapshotJson);
    } catch (Exception error) {
      call.reject("SNAPSHOT_ENCRYPTION_FAILED", error);
      return;
    }

    SQLiteDatabase db = database.getWritableDatabase();
    Cursor existing = db.query("twin_snapshots",
      new String[]{"snapshot_id", "region_id", "captured_at", "feature_count", "source_count", "snapshot_hash", "snapshot_json"},
      "snapshot_id = ?", new String[]{snapshot.optString("snapshot_id")}, null, null, null, "1");
    try {
      if (existing.moveToFirst()) {
        String prior;
        try {
          prior = decryptPayload(getContext(), existing.getString(6));
        } catch (Exception error) {
          call.reject("SNAPSHOT_DECRYPTION_FAILED", error);
          return;
        }
        boolean metadataValid;
        try {
          metadataValid = metadataMatchesSnapshot(snapshot, prior, existing, 0, 1, 2, 3, 4, 5);
        } catch (Exception error) {
          call.reject("SNAPSHOT_METADATA_CHECK_FAILED", error);
          return;
        }
        if (snapshotJson.equals(prior) && metadataValid) {
          JSObject result = new JSObject();
          result.put("available", true);
          result.put("inserted", 0);
          result.put("duplicate", true);
          result.put("snapshotId", snapshot.optString("snapshot_id"));
          call.resolve(result);
        } else {
          call.reject("SNAPSHOT_ID_COLLISION_OR_METADATA_MISMATCH");
        }
        return;
      }
    } finally {
      existing.close();
    }

    android.content.ContentValues values = new android.content.ContentValues();
    values.put("snapshot_id", snapshot.optString("snapshot_id"));
    values.put("region_id", snapshot.optString("region_id"));
    values.put("captured_at", snapshot.optString("captured_at"));
    values.put("feature_count", snapshot.optInt("feature_count"));
    values.put("source_count", snapshot.optJSONArray("source_manifest").length());
    values.put("snapshot_hash", hash);
    values.put("snapshot_json", encrypted);
    values.put("created_at", System.currentTimeMillis());
    try {
      db.insertOrThrow("twin_snapshots", null, values);
      JSObject result = new JSObject();
      result.put("available", true);
      result.put("inserted", 1);
      result.put("duplicate", false);
      result.put("snapshotId", snapshot.optString("snapshot_id"));
      call.resolve(result);
    } catch (Exception error) {
      call.reject("SNAPSHOT_WRITE_FAILED", error);
    }
  }

  @PluginMethod
  public void readTwinSnapshot(PluginCall call) {
    String snapshotId = call.getString("snapshotId", "");
    if (snapshotId.trim().isEmpty()) {
      call.reject("snapshotId is required");
      return;
    }
    SQLiteDatabase db = database.getReadableDatabase();
    Cursor cursor = db.query("twin_snapshots",
      new String[]{"snapshot_id", "region_id", "captured_at", "feature_count", "source_count", "snapshot_hash", "snapshot_json"},
      "snapshot_id = ?", new String[]{snapshotId}, null, null, null, "1");
    try {
      JSObject result = new JSObject();
      result.put("available", true);
      if (!cursor.moveToFirst()) {
        result.put("found", false);
        call.resolve(result);
        return;
      }
      String plaintext = decryptPayload(getContext(), cursor.getString(6));
      JSONObject snapshot = new JSONObject(plaintext);
      if (!metadataMatchesSnapshot(snapshot, plaintext, cursor, 0, 1, 2, 3, 4, 5)) {
        call.reject("SNAPSHOT_METADATA_MISMATCH");
        return;
      }
      result.put("found", true);
      result.put("metadataIntegrity", "MATCHED_TO_ENCRYPTED_SNAPSHOT");
      result.put("snapshot", new JSObject(snapshot.toString()));
      call.resolve(result);
    } catch (Exception error) {
      call.reject("SNAPSHOT_READ_FAILED", error);
    } finally {
      cursor.close();
    }
  }

  @PluginMethod
  public void listTwinSnapshots(PluginCall call) {
    String regionId = call.getString("regionId", "lebanon-mo-us");
    int limit = call.getInt("limit", 20);
    if (regionId == null || regionId.trim().isEmpty() || limit < 1 || limit > 50) {
      call.reject("regionId and limit 1..50 are required");
      return;
    }
    SQLiteDatabase db = database.getReadableDatabase();
    Cursor cursor = db.query("twin_snapshots",
      new String[]{"snapshot_id", "region_id", "captured_at", "feature_count", "source_count", "created_at"},
      "region_id = ?", new String[]{regionId}, null, null, "captured_at DESC, created_at DESC", String.valueOf(limit));
    try {
      JSArray snapshots = new JSArray();
      while (cursor.moveToNext()) {
        JSObject item = new JSObject();
        item.put("snapshotId", cursor.getString(0));
        item.put("regionId", cursor.getString(1));
        item.put("capturedAt", cursor.getString(2));
        item.put("featureCount", cursor.getInt(3));
        item.put("sourceCount", cursor.getInt(4));
        item.put("createdAt", cursor.getLong(5));
        item.put("metadataIntegrity", "UNVERIFIED_UNTIL_READ");
        snapshots.put(item);
      }
      JSObject result = new JSObject();
      result.put("available", true);
      result.put("snapshots", snapshots);
      call.resolve(result);
    } catch (Exception error) {
      call.reject("SNAPSHOT_LIST_FAILED", error);
    } finally {
      cursor.close();
    }
  }

  @PluginMethod
  public void getStatus(PluginCall call) {
    SQLiteDatabase db = database.getReadableDatabase();
    Cursor cursor = db.rawQuery("SELECT COUNT(*), COALESCE(MAX(row_id), 0) FROM evidence_events", null);
    try {
      cursor.moveToFirst();
      JSObject result = new JSObject();
      result.put("available", true);
      result.put("eventCount", cursor.getLong(0));
      result.put("latestSequence", cursor.getLong(1));
      result.put("storage", "ANDROID_APP_PRIVATE_SQLITE");
      Cursor plaintext = db.rawQuery("SELECT COUNT(*) FROM evidence_events WHERE event_json NOT LIKE 'wrenc:v1:%'", null);
      Cursor plaintextSnapshots = db.rawQuery("SELECT COUNT(*) FROM twin_snapshots WHERE snapshot_json NOT LIKE 'wrenc:v1:%'", null);
      boolean payloadEncrypted = false;
      try {
        plaintext.moveToFirst();
        plaintextSnapshots.moveToFirst();
        payloadEncrypted = plaintext.getLong(0) == 0L && plaintextSnapshots.getLong(0) == 0L;
      } finally {
        plaintext.close();
        plaintextSnapshots.close();
      }
      result.put("payloadEncryptedAtRest", payloadEncrypted);
      result.put("metadataEncryptedAtRest", false);
      Cursor snapshots = db.rawQuery("SELECT COUNT(*) FROM twin_snapshots", null);
      try { snapshots.moveToFirst(); result.put("snapshotCount", snapshots.getLong(0)); } finally { snapshots.close(); }
      result.put("indexMetadataVerification", "CHECKED_AGAINST_ENCRYPTED_PAYLOAD_ON_READ");
      result.put("rowOrderIntegrity", "NOT_HASH_CHAINED");
      result.put("keyStorage", "ANDROID_KEYSTORE");
      result.put("networkTransfer", false);
      call.resolve(result);
    } finally {
      cursor.close();
    }
  }

  private static final String KEY_STATE_PREFS = "waveradar_evidence_key_state";
  private static final String KEY_INITIALIZED_MARKER = "payload_key_initialized";

  private static void persistKeyInitialized(Context context) {
    boolean saved = context.getSharedPreferences(KEY_STATE_PREFS, Context.MODE_PRIVATE)
      .edit().putBoolean(KEY_INITIALIZED_MARKER, true).commit();
    if (!saved) throw new IllegalStateException("Could not persist evidence-key lifecycle marker");
  }

  private static SecretKey getExistingKey(Context context) throws Exception {
    KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
    keyStore.load(null);
    if (!keyStore.containsAlias(KEY_ALIAS)) {
      throw new IllegalStateException("Evidence encryption key is missing; encrypted evidence is preserved and key recreation is blocked");
    }
    SecretKey key = (SecretKey) keyStore.getKey(KEY_ALIAS, null);
    if (key == null) {
      throw new IllegalStateException("Evidence encryption key is unavailable; encrypted evidence is preserved");
    }
    persistKeyInitialized(context);
    return key;
  }

  private static synchronized SecretKey getOrCreateKey(Context context) throws Exception {
    KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
    keyStore.load(null);
    if (keyStore.containsAlias(KEY_ALIAS)) {
      SecretKey key = (SecretKey) keyStore.getKey(KEY_ALIAS, null);
      if (key == null) throw new IllegalStateException("Existing evidence encryption key is unavailable; refusing to replace it");
      persistKeyInitialized(context);
      return key;
    }
    boolean wasInitialized = context.getSharedPreferences(KEY_STATE_PREFS, Context.MODE_PRIVATE)
      .getBoolean(KEY_INITIALIZED_MARKER, false);
    if (wasInitialized) {
      throw new IllegalStateException("Evidence encryption key was previously initialized but is now missing; refusing to generate a replacement");
    }
    KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
    KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
      KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
      .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
      .setKeySize(256)
      .setRandomizedEncryptionRequired(true)
      .build();
    generator.init(spec);
    SecretKey created = generator.generateKey();
    persistKeyInitialized(context);
    return created;
  }

  private static boolean metadataMatchesSnapshot(
    JSONObject snapshot, String plaintext, Cursor cursor,
    int idColumn, int regionColumn, int capturedColumn, int featureColumn,
    int sourceColumn, int hashColumn
  ) throws Exception {
    JSONArray manifest = snapshot.optJSONArray("source_manifest");
    return snapshot.optString("snapshot_id", "").equals(cursor.getString(idColumn))
      && snapshot.optString("region_id", "").equals(cursor.getString(regionColumn))
      && snapshot.optString("captured_at", "").equals(cursor.getString(capturedColumn))
      && snapshot.optInt("feature_count", -1) == cursor.getInt(featureColumn)
      && manifest != null && manifest.length() == cursor.getInt(sourceColumn)
      && sha256(plaintext).equals(cursor.getString(hashColumn));
  }

  private static String sha256(String value) throws Exception {
    byte[] digest = MessageDigest.getInstance("SHA-256")
      .digest(value.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    StringBuilder hex = new StringBuilder();
    for (byte item : digest) hex.append(String.format(Locale.US, "%02x", item & 0xff));
    return hex.toString();
  }

  private static Long parseUtcTimestamp(String value) {
    if (value == null || !value.matches("^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$")) return null;
    SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
    format.setLenient(false);
    format.setTimeZone(TimeZone.getTimeZone("UTC"));
    try {
      Date parsed = format.parse(value);
      return parsed == null ? null : parsed.getTime();
    } catch (Exception ignored) {
      return null;
    }
  }

  private static boolean hasOnlyKeys(JSONObject object, String... allowed) {
    if (object == null) return false;
    java.util.Iterator<String> keys = object.keys();
    while (keys.hasNext()) {
      String key = keys.next();
      boolean found = false;
      for (String allowedKey : allowed) {
        if (allowedKey.equals(key)) { found = true; break; }
      }
      if (!found) return false;
    }
    return true;
  }

  private static boolean containsString(JSONArray values, String target) {
    if (values == null) return false;
    for (int i = 0; i < values.length(); i++) {
      if (target.equals(values.optString(i))) return true;
    }
    return false;
  }

  private static String validateRightsMetadata(JSONObject metadata, long now) {
    if (metadata == null) return "SOURCE_RIGHTS_METADATA_MISSING";
    String state = metadata.optString("rights_state", "");
    if (!"APPROVED".equals(state) && !"APPROVED_WITH_CONDITIONS".equals(state)) return "SOURCE_RIGHTS_NOT_APPROVED";
    if (!metadata.optBoolean("persistence_allowed", false)
      || !metadata.optBoolean("offline_cache_allowed", false)
      || !metadata.optBoolean("offline_cache_authorized", false)
      || !"persistence".equals(metadata.optString("authorized_use", ""))
      || !containsString(metadata.optJSONArray("authorized_uses"), "persistence")
      || !containsString(metadata.optJSONArray("authorized_uses"), "offline")) return "SOURCE_USE_PERMISSION_MISSING";
    if (metadata.optString("license", "").trim().isEmpty()
      || metadata.optString("source_id", "").trim().isEmpty()
      || !metadata.optString("source_url", "").startsWith("https://")
      || !metadata.optString("terms_url", "").startsWith("https://")
      || metadata.optString("rights_review_reference", "").trim().isEmpty()) return "SOURCE_REVIEW_EVIDENCE_INCOMPLETE";
    Long reviewedAt = parseUtcTimestamp(metadata.optString("rights_reviewed_at", null));
    if (reviewedAt == null || reviewedAt > now) return "SOURCE_REVIEW_TIMESTAMP_INVALID";
    if (!metadata.isNull("rights_expiry")) {
      Long expiry = parseUtcTimestamp(metadata.optString("rights_expiry", null));
      if (expiry == null || expiry <= now) return "SOURCE_RIGHTS_EXPIRED";
    }
    if ("APPROVED_WITH_CONDITIONS".equals(state)) {
      if (!metadata.optBoolean("conditions_satisfied", false)) return "SOURCE_CONDITIONS_UNSATISFIED";
      Long conditionsAt = parseUtcTimestamp(metadata.optString("conditions_reviewed_at", null));
      if (conditionsAt == null || conditionsAt > now) return "SOURCE_CONDITIONS_REVIEW_INVALID";
    }
    return null;
  }

  private static String validateSnapshotForPersistence(JSONObject snapshot) {
    if (snapshot == null || !"waveradar-lebanon-twin-snapshot-v1".equals(snapshot.optString("schema_version", ""))) return "SNAPSHOT_SCHEMA_INVALID";
    if (!hasOnlyKeys(snapshot, "schema_version", "snapshot_id", "region_id", "captured_at",
      "coordinate_reference_system", "feature_count", "authorized_layers", "source_manifest",
      "blocked_layers", "persistence_allowed", "offline_cache_allowed", "quality_status",
      "operational_eligibility", "storage_policy", "limitations")) return "SNAPSHOT_PROPERTIES_INVALID";
    if (!"lebanon-mo-us".equals(snapshot.optString("region_id", ""))) return "SNAPSHOT_REGION_INVALID";
    if (snapshot.optString("snapshot_id", "").trim().isEmpty()) return "SNAPSHOT_ID_REQUIRED";
    Long capturedAt = parseUtcTimestamp(snapshot.optString("captured_at", null));
    if (capturedAt == null || capturedAt > System.currentTimeMillis() + 60000L) return "SNAPSHOT_CAPTURE_TIME_INVALID";
    if (!"EPSG:4326".equals(snapshot.optString("coordinate_reference_system", ""))) return "SNAPSHOT_CRS_INVALID";
    if (!snapshot.optBoolean("persistence_allowed", false) || !snapshot.optBoolean("offline_cache_allowed", false)) return "SNAPSHOT_USE_NOT_AUTHORIZED";
    if (!"NOT_ASSESSED".equals(snapshot.optString("quality_status", "")) || snapshot.optBoolean("operational_eligibility", true)) return "SNAPSHOT_QUALITY_OR_OPERATIONAL_FLAG_INVALID";
    if (!"ENCRYPTED_ANDROID_SQLITE_APP_PRIVATE".equals(snapshot.optString("storage_policy", ""))) return "SNAPSHOT_STORAGE_POLICY_INVALID";
    JSONArray layers = snapshot.optJSONArray("authorized_layers");
    JSONArray manifest = snapshot.optJSONArray("source_manifest");
    JSONArray blocked = snapshot.optJSONArray("blocked_layers");
    if (layers == null || layers.length() == 0 || manifest == null || manifest.length() != layers.length() || blocked == null) return "SNAPSHOT_LAYER_MANIFEST_INVALID";
    for (int i = 0; i < blocked.length(); i++) {
      JSONObject blockedLayer = blocked.optJSONObject(i);
      if (blockedLayer == null || blockedLayer.has("features")
        || !hasOnlyKeys(blockedLayer, "layer_key", "source_name", "rights_state", "feature_count", "persistence_reason", "offline_reason")) return "BLOCKED_LAYER_PAYLOAD_MUST_NOT_BE_PERSISTED";
    }
    Object featureCountValue = snapshot.opt("feature_count");
    if (!(featureCountValue instanceof Number)
      || !Double.isFinite(((Number) featureCountValue).doubleValue())
      || Math.rint(((Number) featureCountValue).doubleValue()) != ((Number) featureCountValue).doubleValue()) {
      return "SNAPSHOT_FEATURE_COUNT_INVALID";
    }
    long count = 0;
    long now = System.currentTimeMillis();
    java.util.HashSet<String> layerKeys = new java.util.HashSet<>();
    for (int i = 0; i < layers.length(); i++) {
      JSONObject layer = layers.optJSONObject(i);
      JSONObject metadata = layer == null ? null : layer.optJSONObject("metadata");
      JSONArray features = layer == null ? null : layer.optJSONArray("features");
      JSONObject manifestEntry = manifest.optJSONObject(i);
      if (layer == null || metadata == null || features == null || features.length() == 0 || manifestEntry == null
        || !hasOnlyKeys(layer, "layer_key", "metadata", "features")
        || metadata.has("features") || metadata.has("geometry")
        || manifestEntry.has("features") || manifestEntry.has("geometry")) return "SNAPSHOT_LAYER_INVALID";
      String layerKey = layer.optString("layer_key", "");
      if (layerKey.trim().isEmpty() || !layerKeys.add(layerKey)) return "SNAPSHOT_LAYER_KEY_INVALID";
      String rightsError = validateRightsMetadata(metadata, now);
      if (rightsError != null) return rightsError;
      // Compare the complete rights record recursively without relying on
      // JSONObject.similar(), which is not available in Android's org.json API.
      if (!jsonValuesEqual(metadata, manifestEntry)) return "SNAPSHOT_SOURCE_MANIFEST_MISMATCH";
      count += features.length();
    }
    if (snapshot.optInt("feature_count", -1) != count) return "SNAPSHOT_FEATURE_COUNT_MISMATCH";
    return null;
  }

  private static boolean jsonValuesEqual(Object left, Object right) {
    if (left instanceof JSONObject && right instanceof JSONObject) {
      JSONObject a = (JSONObject) left;
      JSONObject b = (JSONObject) right;
      if (a.length() != b.length()) return false;
      java.util.Iterator<String> keys = a.keys();
      while (keys.hasNext()) {
        String key = keys.next();
        if (!b.has(key) || !jsonValuesEqual(a.opt(key), b.opt(key))) return false;
      }
      return true;
    }
    if (left instanceof JSONArray && right instanceof JSONArray) {
      JSONArray a = (JSONArray) left;
      JSONArray b = (JSONArray) right;
      if (a.length() != b.length()) return false;
      for (int i = 0; i < a.length(); i++) {
        if (!jsonValuesEqual(a.opt(i), b.opt(i))) return false;
      }
      return true;
    }
    if (left == JSONObject.NULL || right == JSONObject.NULL) return left == right;
    if (left instanceof Number && right instanceof Number) {
      try {
        return new java.math.BigDecimal(left.toString())
          .compareTo(new java.math.BigDecimal(right.toString())) == 0;
      } catch (NumberFormatException ignored) {
        return false;
      }
    }
    return left != null && right != null && left.equals(right);
  }

  private static boolean validOptionalLong(JSONObject event, String key) {
    if (!event.has(key) || event.isNull(key)) return true;
    Object value = event.opt(key);
    if (!(value instanceof Number)) return false;
    double number = ((Number) value).doubleValue();
    return Double.isFinite(number) && Math.rint(number) == number
      && Math.abs(number) <= 9007199254740991d;
  }

  private static boolean validOptionalString(JSONObject event, String key) {
    return !event.has(key) || event.isNull(key) || event.opt(key) instanceof String;
  }

  private static boolean metadataMatches(
    JSONObject event,
    Cursor cursor,
    int eventIdColumn,
    int incidentIdColumn,
    int capturedAtColumn,
    int receivedAtColumn,
    int clockDomainColumn
  ) {
    if (event == null) return false;
    if (!event.optString("eventId", "").equals(cursor.getString(eventIdColumn))) return false;
    if (!event.optString("incidentId", "").equals(cursor.getString(incidentIdColumn))) return false;
    boolean hasCapturedAt = event.has("capturedAt") && !event.isNull("capturedAt");
    if (hasCapturedAt != !cursor.isNull(capturedAtColumn)) return false;
    if (hasCapturedAt && event.optLong("capturedAt", Long.MIN_VALUE) != cursor.getLong(capturedAtColumn)) return false;
    boolean hasReceivedAt = event.has("receivedAt") && !event.isNull("receivedAt");
    if (hasReceivedAt != !cursor.isNull(receivedAtColumn)) return false;
    if (hasReceivedAt && event.optLong("receivedAt", Long.MIN_VALUE) != cursor.getLong(receivedAtColumn)) return false;
    String eventClock = event.isNull("clockDomain") ? null : event.optString("clockDomain", null);
    String storedClock = cursor.isNull(clockDomainColumn) ? null : cursor.getString(clockDomainColumn);
    return eventClock == null ? storedClock == null : eventClock.equals(storedClock);
  }

  private static String encryptPayload(Context context, String plaintext) throws Exception {
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey(context));
    byte[] iv = cipher.getIV();
    byte[] encrypted = cipher.doFinal(plaintext.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    byte[] combined = new byte[iv.length + encrypted.length];
    System.arraycopy(iv, 0, combined, 0, iv.length);
    System.arraycopy(encrypted, 0, combined, iv.length, encrypted.length);
    return ENCRYPTED_PREFIX + Base64.encodeToString(combined, Base64.NO_WRAP);
  }

  private static String decryptPayload(Context context, String stored) throws Exception {
    if (stored == null || !stored.startsWith(ENCRYPTED_PREFIX)) return stored;
    byte[] combined = Base64.decode(stored.substring(ENCRYPTED_PREFIX.length()), Base64.NO_WRAP);
    if (combined.length <= 12) throw new IllegalStateException("Encrypted evidence payload is truncated");
    byte[] iv = java.util.Arrays.copyOfRange(combined, 0, 12);
    byte[] ciphertext = java.util.Arrays.copyOfRange(combined, 12, combined.length);
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.DECRYPT_MODE, getExistingKey(context), new GCMParameterSpec(128, iv));
    return new String(cipher.doFinal(ciphertext), java.nio.charset.StandardCharsets.UTF_8);
  }

  private static final class EvidenceDb extends SQLiteOpenHelper {
    private final Context appContext;
    EvidenceDb(Context context) {
      super(context, "waveradar_evidence.db", null, 3);
      this.appContext = context.getApplicationContext();
    }
    private void createSnapshotTable(SQLiteDatabase db) {
      db.execSQL("CREATE TABLE IF NOT EXISTS twin_snapshots (" +
        "snapshot_id TEXT PRIMARY KEY," +
        "region_id TEXT NOT NULL," +
        "captured_at TEXT NOT NULL," +
        "feature_count INTEGER NOT NULL," +
        "source_count INTEGER NOT NULL," +
        "snapshot_hash TEXT NOT NULL," +
        "snapshot_json TEXT NOT NULL," +
        "created_at INTEGER NOT NULL)");
      db.execSQL("CREATE INDEX IF NOT EXISTS twin_snapshot_region_time ON twin_snapshots(region_id, captured_at)");
    }
    @Override public void onCreate(SQLiteDatabase db) {
      db.execSQL("CREATE TABLE evidence_events (" +
        "row_id INTEGER PRIMARY KEY AUTOINCREMENT," +
        "event_id TEXT NOT NULL UNIQUE," +
        "incident_id TEXT NOT NULL," +
        "captured_at INTEGER," +
        "received_at INTEGER," +
        "clock_domain TEXT," +
        "event_json TEXT NOT NULL)");
      db.execSQL("CREATE INDEX evidence_incident_sequence ON evidence_events(incident_id, row_id)");
      createSnapshotTable(db);
    }
    @Override public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
      // Additive migration: encrypt existing plaintext payloads in place; never drop evidence.
      if (oldVersion < 2) {
        Cursor cursor = db.query("evidence_events", new String[]{"row_id", "event_json"}, null, null, null, null, null);
        try {
          while (cursor.moveToNext()) {
            String stored = cursor.getString(1);
            if (stored != null && !stored.startsWith(ENCRYPTED_PREFIX)) {
              android.content.ContentValues values = new android.content.ContentValues();
              try {
                values.put("event_json", encryptPayload(appContext, stored));
              } catch (Exception error) {
                throw new IllegalStateException("Evidence encryption migration failed; existing row preserved", error);
              }
              db.update("evidence_events", values, "row_id = ?", new String[]{String.valueOf(cursor.getLong(0))});
            }
          }
        } finally {
          cursor.close();
        }
      }
      if (oldVersion < 3) createSnapshotTable(db);
    }
  }
}
