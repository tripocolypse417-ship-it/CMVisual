import { createRightsBoundLayerPackage, evaluateLayerUse } from './dataRights.js';

export const LEBANON_TWIN_SNAPSHOT_SCHEMA = 'waveradar-lebanon-twin-snapshot-v1';
export const LEBANON_TWIN_REGION_ID = 'lebanon-mo-us';

function deepFreeze(value, seen = new WeakSet()) {
  if (!value || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) deepFreeze(value[key], seen);
  return Object.freeze(value);
}


function isJsonSafe(value, seen = new WeakSet()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object' || seen.has(value)) return false;
  if (Object.getOwnPropertySymbols(value).length) return false;
  const isArray = Array.isArray(value);
  const prototype = Object.getPrototypeOf(value);
  if (!isArray && prototype !== Object.prototype && prototype !== null) return false;
  const keys = Object.keys(value);
  if (isArray && (keys.length !== value.length || keys.some((key, index) => key !== String(index)))) return false;
  const descriptors = Object.getOwnPropertyDescriptors(value);
  seen.add(value);
  const valid = keys.every(key => Object.prototype.hasOwnProperty.call(descriptors[key], 'value')
    && descriptors[key].enumerable
    && isJsonSafe(descriptors[key].value, seen));
  seen.delete(value);
  return valid;
}

function stableJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(stableJson).join(',') + ']';
  return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stableJson(value[key])).join(',') + '}';
}

/**
 * Revalidate the complete snapshot at the storage boundary.
 * Boolean authorization flags alone are never accepted as proof of rights.
 */
export function validatePersistableLebanonSnapshot(snapshot, now = Date.now()) {
  const deny = reason => ({ allowed: false, reason });
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return deny('SNAPSHOT_NOT_OBJECT');
  try { if (!isJsonSafe(snapshot)) return deny('SNAPSHOT_NOT_JSON_SAFE'); } catch { return deny('SNAPSHOT_NOT_JSON_SAFE'); }
  const allowedTopLevel = ['schema_version', 'snapshot_id', 'region_id', 'captured_at', 'coordinate_reference_system', 'feature_count', 'authorized_layers', 'source_manifest', 'blocked_layers', 'persistence_allowed', 'offline_cache_allowed', 'quality_status', 'operational_eligibility', 'storage_policy', 'limitations'];
  if (Object.keys(snapshot).some(key => !allowedTopLevel.includes(key))) return deny('SNAPSHOT_PROPERTIES_INVALID');
  if (snapshot.schema_version !== LEBANON_TWIN_SNAPSHOT_SCHEMA) return deny('SNAPSHOT_SCHEMA_INVALID');
  if (snapshot.region_id !== LEBANON_TWIN_REGION_ID) return deny('SNAPSHOT_REGION_INVALID');
  if (typeof snapshot.snapshot_id !== 'string' || !snapshot.snapshot_id.trim()) return deny('SNAPSHOT_ID_REQUIRED');
  if (typeof snapshot.captured_at !== 'string') return deny('SNAPSHOT_CAPTURE_TIME_INVALID');
  const captured = Date.parse(snapshot.captured_at);
  if (!Number.isFinite(captured) || new Date(captured).toISOString() !== snapshot.captured_at || captured > now + 60000) {
    return deny('SNAPSHOT_CAPTURE_TIME_INVALID');
  }
  if (snapshot.coordinate_reference_system !== 'EPSG:4326') return deny('SNAPSHOT_CRS_INVALID');
  if (snapshot.persistence_allowed !== true || snapshot.offline_cache_allowed !== true) return deny('SNAPSHOT_USE_NOT_AUTHORIZED');
  if (snapshot.quality_status !== 'NOT_ASSESSED' || snapshot.operational_eligibility !== false
    || snapshot.storage_policy !== 'ENCRYPTED_ANDROID_SQLITE_APP_PRIVATE') return deny('SNAPSHOT_SAFETY_FLAGS_INVALID');
  if (!Array.isArray(snapshot.authorized_layers) || snapshot.authorized_layers.length === 0
    || !Array.isArray(snapshot.source_manifest) || snapshot.source_manifest.length !== snapshot.authorized_layers.length
    || !Array.isArray(snapshot.blocked_layers)) return deny('SNAPSHOT_LAYER_MANIFEST_INVALID');

  for (const blocked of snapshot.blocked_layers) {
    const allowedBlockedKeys = ['layer_key', 'source_name', 'rights_state', 'feature_count', 'persistence_reason', 'offline_reason'];
    if (!blocked || typeof blocked !== 'object' || Array.isArray(blocked)
      || Object.hasOwn(blocked, 'features') || Object.hasOwn(blocked, 'geometry')
      || Object.keys(blocked).some(key => !allowedBlockedKeys.includes(key))) {
      return deny('BLOCKED_LAYER_PAYLOAD_MUST_NOT_BE_PERSISTED');
    }
  }

  const layerKeys = new Set();
  let featureCount = 0;
  for (let index = 0; index < snapshot.authorized_layers.length; index += 1) {
    const layer = snapshot.authorized_layers[index];
    const manifest = snapshot.source_manifest[index];
    if (!layer || typeof layer !== 'object' || Array.isArray(layer)
      || Object.keys(layer).some(key => !['layer_key', 'metadata', 'features'].includes(key))
      || typeof layer.layer_key !== 'string' || !layer.layer_key.trim() || layerKeys.has(layer.layer_key)
      || !Array.isArray(layer.features) || layer.features.length === 0
      || !layer.metadata || typeof layer.metadata !== 'object' || Array.isArray(layer.metadata)
      || !manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
      return deny('SNAPSHOT_LAYER_INVALID');
    }
    layerKeys.add(layer.layer_key);
    const metadata = layer.metadata;
    const sourceUrl = (() => {
      try {
        const parsed = new URL(metadata.source_url);
        return parsed.protocol === 'https:' && Boolean(parsed.hostname) && !parsed.username && !parsed.password;
      } catch { return false; }
    })();
    if (typeof metadata.source_id !== 'string' || !metadata.source_id.trim() || !sourceUrl
      || typeof metadata.rights_review_reference !== 'string' || !metadata.rights_review_reference.trim()) {
      return deny('SNAPSHOT_SOURCE_PROVENANCE_INCOMPLETE');
    }
    const persistence = evaluateLayerUse(metadata, 'persistence', now);
    const offline = evaluateLayerUse(metadata, 'offline', now);
    if (!persistence.allowed) return deny('SNAPSHOT_PERSISTENCE_RIGHTS_' + persistence.reason);
    if (!offline.allowed) return deny('SNAPSHOT_OFFLINE_RIGHTS_' + offline.reason);
    if (metadata.authorized_use !== 'persistence' || metadata.offline_cache_authorized !== true
      || !Array.isArray(metadata.authorized_uses)
      || !metadata.authorized_uses.includes('persistence') || !metadata.authorized_uses.includes('offline')) {
      return deny('SNAPSHOT_AUTHORIZED_USE_ATTESTATION_MISSING');
    }
    if (stableJson(metadata) !== stableJson(manifest)) return deny('SNAPSHOT_SOURCE_MANIFEST_MISMATCH');
    try {
      JSON.stringify(layer.features);
      featureCount += layer.features.length;
    } catch {
      return deny('SNAPSHOT_FEATURES_NOT_JSON_SAFE');
    }
  }
  if (!Number.isSafeInteger(snapshot.feature_count) || snapshot.feature_count !== featureCount || featureCount < 1) {
    return deny('SNAPSHOT_FEATURE_COUNT_MISMATCH');
  }
  return { allowed: true, reason: 'SNAPSHOT_RIGHTS_AND_INTEGRITY_CONTRACT_VALIDATED' };
}

/** Check current redistribution permission before creating a plaintext snapshot export. */
export function canExportLebanonSnapshot(snapshot, now = Date.now()) {
  if (!snapshot || snapshot.region_id !== LEBANON_TWIN_REGION_ID
    || !Array.isArray(snapshot.authorized_layers) || snapshot.authorized_layers.length === 0) {
    return { allowed: false, blocked_layers: [], reason: 'SNAPSHOT_INVALID_OR_EMPTY' };
  }
  const blockedLayers = snapshot.authorized_layers.flatMap(layer => {
    const decision = evaluateLayerUse(layer?.metadata || {}, 'redistribution', now);
    return decision.allowed ? [] : [{
      layer_key: layer?.layer_key || null,
      reason: decision.reason,
    }];
  });
  return {
    allowed: blockedLayers.length === 0,
    blocked_layers: blockedLayers,
    reason: blockedLayers.length === 0 ? 'REDISTRIBUTION_AUTHORIZED' : 'REDISTRIBUTION_PERMISSION_MISSING',
  };
}

/**
 * Build an encrypted-storage candidate from only layers explicitly authorized
 * for BOTH persistence and offline caching. Denied layers contribute metadata
 * and reasons only; their feature payloads are never copied into the package.
 */
export function buildPersistableLebanonSnapshot({
  layers = {},
  capturedAt = new Date().toISOString(),
  snapshotId = null,
  now = Date.now(),
} = {}) {
  if (!layers || typeof layers !== 'object' || Array.isArray(layers)) {
    throw new TypeError('LEBANON_SNAPSHOT_LAYERS_MUST_BE_OBJECT');
  }
  const captured = Date.parse(capturedAt);
  if (!Number.isFinite(captured) || new Date(captured).toISOString() !== capturedAt) {
    throw new TypeError('LEBANON_SNAPSHOT_CAPTURE_TIME_MUST_BE_CANONICAL_UTC');
  }

  const authorizedLayers = [];
  const blockedLayers = [];
  for (const [layerKey, collection] of Object.entries(layers)) {
    if (!collection) continue;
    const features = Array.isArray(collection.features) ? collection.features : null;
    const metadata = collection.metadata || {};
    if (!features) {
      blockedLayers.push({
        layer_key: layerKey,
        source_name: metadata.source || metadata.title || null,
        feature_count: 0,
        persistence_reason: 'FEATURE_COLLECTION_INVALID',
        offline_reason: 'FEATURE_COLLECTION_INVALID',
      });
      continue;
    }
    if (features.length === 0) continue;
    const persistence = evaluateLayerUse(metadata, 'persistence', now);
    const offline = evaluateLayerUse(metadata, 'offline', now);
    const provenanceComplete = typeof metadata.source_id === 'string' && metadata.source_id.trim().length > 0
      && typeof metadata.source_url === 'string' && metadata.source_url.startsWith('https://')
      && typeof metadata.rights_review_reference === 'string' && metadata.rights_review_reference.trim().length > 0;
    if (!provenanceComplete || !persistence.allowed || !offline.allowed) {
      blockedLayers.push({
        layer_key: layerKey,
        source_name: metadata.source || metadata.title || null,
        rights_state: metadata.rights_state || 'UNKNOWN',
        feature_count: features.length,
        persistence_reason: provenanceComplete ? persistence.reason : 'SOURCE_PROVENANCE_INCOMPLETE',
        offline_reason: provenanceComplete ? offline.reason : 'SOURCE_PROVENANCE_INCOMPLETE',
      });
      continue;
    }
    const rightsBound = createRightsBoundLayerPackage(features, metadata, 'persistence', now);
    const authorizedMetadata = deepFreeze({
      ...rightsBound.metadata,
      authorized_uses: ['persistence', 'offline'],
      offline_cache_authorized: true,
    });
    authorizedLayers.push(deepFreeze({
      layer_key: layerKey,
      metadata: authorizedMetadata,
      features: rightsBound.features,
    }));
  }

  const featureCount = authorizedLayers.reduce((sum, layer) => sum + layer.features.length, 0);
  const allowed = authorizedLayers.length > 0 && featureCount > 0;
  // Keep the audit manifest detached from the feature-bearing layer object.
  const sourceManifest = authorizedLayers.map(layer => deepFreeze(structuredClone(layer.metadata)));
  return deepFreeze({
    schema_version: LEBANON_TWIN_SNAPSHOT_SCHEMA,
    snapshot_id: snapshotId || 'lebanon-mo-' + capturedAt.replace(/[^0-9]/g, '').slice(0, 17),
    region_id: LEBANON_TWIN_REGION_ID,
    captured_at: capturedAt,
    coordinate_reference_system: 'EPSG:4326',
    feature_count: featureCount,
    authorized_layers: authorizedLayers,
    source_manifest: sourceManifest,
    blocked_layers: blockedLayers,
    persistence_allowed: allowed,
    offline_cache_allowed: allowed,
    quality_status: 'NOT_ASSESSED',
    operational_eligibility: false,
    storage_policy: allowed ? 'ENCRYPTED_ANDROID_SQLITE_APP_PRIVATE' : 'NOT_PERSISTED_NO_AUTHORIZED_SOURCES',
    limitations: [
      'Only source layers with explicit, current persistence and offline-cache permission are included.',
      'Blocked layers contribute no feature payload to this snapshot.',
      'Source authorization does not validate geographic accuracy, completeness, or real-world identity.',
      'Snapshot storage does not authorize operational use, prediction, or life-safety decisions.',
    ],
  });
}
