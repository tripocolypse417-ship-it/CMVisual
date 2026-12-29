import { createRightsBoundLayerPackage, evaluateLayerUse } from './dataRights.js';

export const LEBANON_TWIN_SNAPSHOT_SCHEMA = 'waveradar-lebanon-twin-snapshot-v1';
export const LEBANON_TWIN_REGION_ID = 'lebanon-mo-us';

function deepFreeze(value, seen = new WeakSet()) {
  if (!value || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) deepFreeze(value[key], seen);
  return Object.freeze(value);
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
  const sourceManifest = authorizedLayers.map(layer => layer.metadata);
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
