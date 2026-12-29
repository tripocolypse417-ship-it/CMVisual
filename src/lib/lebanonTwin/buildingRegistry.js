import { isPolygonGeometry } from './geo.js';
import { evaluateLayerUse } from './dataRights.js';

const UNKNOWN_BUILDING_ATTRIBUTES = Object.freeze({
  height_m: null,
  floor_count: null,
  occupancy: null,
  building_use: null,
  roof_type: null,
  entrance_locations: null,
  interior_topology: null,
  structural_system: null,
});

function stableGeometryText(value) {
  if (Array.isArray(value)) return '[' + value.map(stableGeometryText).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map((key) => JSON.stringify(key) + ':' + stableGeometryText(value[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

function cloneValue(value) {
  return structuredClone(value);
}

function deepFreeze(value, seen = new WeakSet()) {
  if (!value || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) deepFreeze(value[key], seen);
  return Object.freeze(value);
}

function geometryFingerprint(geometry) {
  // Compact deterministic comparison token, not a cryptographic integrity digest.
  const text = stableGeometryText(geometry);
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    first = Math.imul(first ^ code, 0x01000193) >>> 0;
    second = (Math.imul(second ^ code, 0x85ebca6b) + index) >>> 0;
  }
  return 'geometry-v1:' + first.toString(16).padStart(8, '0') + second.toString(16).padStart(8, '0');
}

function normalizeSourceName(value) {
  return typeof value === 'string' ? value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') : '';
}

function normalizeSourceId(feature) {
  const properties = feature?.properties || {};
  const raw = properties.source_id ?? feature?.id;
  return raw === null || raw === undefined || String(raw).trim() === '' ? null : String(raw).trim();
}

/**
 * Build a source-separated, in-memory registry from reference footprints.
 * Records are never merged across providers: geometric similarity is not
 * proof that two records represent the same real-world building.
 */
export function buildBuildingRegistry(collections, { region = 'Lebanon, Missouri, USA' } = {}) {
  if (!Array.isArray(collections)) throw new TypeError('Building source collections must be an array.');

  const candidates = [];
  const quarantined = [];
  for (const collection of collections) {
    if (!collection) continue;
    const metadata = collection.metadata || {};
    const sourceName = normalizeSourceName(metadata.source || metadata.title);
    if (!sourceName || !Array.isArray(collection.features)) {
      quarantined.push({ reason: 'SOURCE_METADATA_OR_FEATURES_INVALID', source: sourceName || null });
      continue;
    }
    for (const feature of collection.features) {
      const sourceId = normalizeSourceId(feature);
      const geometry = feature?.geometry;
      if (!sourceId) {
        quarantined.push({ reason: 'SOURCE_ID_MISSING', source: sourceName });
        continue;
      }
      if (!isPolygonGeometry(geometry)) {
        quarantined.push({ reason: 'FOOTPRINT_GEOMETRY_INVALID', source: sourceName, source_id: sourceId });
        continue;
      }
      const properties = feature.properties || {};
      const isolatedGeometry = cloneValue(geometry);
      const isolatedProperties = cloneValue(properties);
      const fingerprint = geometryFingerprint(isolatedGeometry);
      candidates.push({
        registry_id: sourceName + ':' + sourceId,
        source_id: sourceId,
        source: metadata.source || metadata.title,
        source_version: properties.source_version ?? properties.version ?? null,
        source_timestamp: properties.source_timestamp ?? properties.timestamp ?? null,
        retrieved_at: properties.retrieved_at ?? metadata.retrieved_at ?? null,
        license: properties.license ?? metadata.license ?? null,
        rights_state: metadata.rights_state ?? 'UNKNOWN',
        rights_decisions: Object.freeze(Object.fromEntries(
          ['transient', 'persistence', 'offline', 'derivative', 'redistribution', 'commercial']
            .map((use) => [use, evaluateLayerUse(metadata, use)])
        )),
        persistence_allowed: metadata.persistence_allowed === true
          && evaluateLayerUse(metadata, 'persistence').allowed,
        evidence_class: 'REFERENCE_DATA',
        validation_state: 'UNVERIFIED',
        geometry_version: fingerprint,
        geometry: isolatedGeometry,
        source_attributes: isolatedProperties,
        attributes: { ...UNKNOWN_BUILDING_ATTRIBUTES },
      });
    }
  }

  const byIdentity = new Map();
  for (const candidate of candidates) {
    const list = byIdentity.get(candidate.registry_id) || [];
    list.push(candidate);
    byIdentity.set(candidate.registry_id, list);
  }

  const records = [];
  const duplicateIdentities = [];
  for (const [registryId, list] of byIdentity) {
    if (list.length !== 1) {
      duplicateIdentities.push(registryId);
      for (const item of list) quarantined.push({
        reason: 'DUPLICATE_SOURCE_IDENTITY',
        registry_id: registryId,
        geometry_version: item.geometry_version,
      });
      continue;
    }
    records.push(list[0]);
  }

  records.sort((a, b) => a.registry_id.localeCompare(b.registry_id));
  return deepFreeze({
    region,
    records,
    quarantined,
    duplicate_identities: duplicateIdentities.sort(),
    counts: {
      input_collections: collections.filter(Boolean).length,
      accepted_records: records.length,
      quarantined_records: quarantined.length,
      duplicate_identities: duplicateIdentities.length,
      transient_authorized_records: records.filter((record) => record.rights_decisions.transient.allowed).length,
      persistence_authorized_records: records.filter((record) => record.rights_decisions.persistence.allowed).length,
      rights_blocked_records: records.filter((record) => !record.rights_decisions.transient.allowed).length,
      geometry_validated: 0,
      independently_validated: 0,
    },
    storage_policy: 'IN_MEMORY_ONLY_NO_PERSISTENCE_OR_OFFLINE_CACHE',
    identity_policy: 'SOURCE_SCOPED_NO_CROSS_SOURCE_MERGE',
    warning: 'Registry entries are source records, not confirmed unique physical buildings. Geometry validity is a structural check only; source accuracy, completeness, and real-world identity remain unverified.',
  });
}
