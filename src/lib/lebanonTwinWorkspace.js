import { buildBuildingRegistry } from './lebanonTwin/buildingRegistry.js';
import { createEvidenceLedger } from './evidenceLedger.js';
import { buildLebanonTemporalEvidenceProjection, buildLebanonEvidenceLedgerProjection } from './lebanonTemporalEvidenceBridge.js';

export const LEBANON_TWIN_REGION_ID = 'lebanon-mo-us';
export const LEBANON_TWIN_WORKSPACE_VERSION = '1.0.0';

function featureCount(collection) {
  return Array.isArray(collection?.features) ? collection.features.length : 0;
}

function sourceManifest(layers) {
  return Object.entries(layers).flatMap(([layerKey, collection]) => {
    if (!collection) return [];
    const metadata = collection.metadata || {};
    return [{
      layer_key: layerKey,
      source_name: metadata.source || metadata.title || null,
      source_id: metadata.source_id || metadata.sourceId || null,
      source_url: metadata.source_url || metadata.url || null,
      license: metadata.license || null,
      rights_state: metadata.rights_state || 'UNKNOWN',
      retrieved_at: metadata.retrieved_at || null,
      feature_count: featureCount(collection),
    }];
  });
}

/**
 * Compose Lebanon's current geographic reference layers, source-scoped
 * building registry, and an optional read-only temporal evidence projection.
 *
 * This function is an in-memory composition boundary only. It performs no
 * persistence, caching, event ingestion, prediction, or operational promotion.
 * Callers may supply raw canonical v1 event envelopes or a normalized evidence
 * ledger. Both projections are constructed inside this boundary; a caller-
 * supplied projection is never accepted as trusted input.
 */
export function buildLebanonTwinWorkspace({
  layers = {},
  eventEnvelopes = null,
  evidenceLedger = null,
  capturedAt = new Date().toISOString(),
  snapshotId = null,
} = {}) {
  if (!layers || typeof layers !== 'object' || Array.isArray(layers)) {
    throw new TypeError('LEBANON_WORKSPACE_LAYERS_MUST_BE_OBJECT');
  }
  const captured = Date.parse(capturedAt);
  if (!Number.isFinite(captured) || new Date(captured).toISOString() !== capturedAt) {
    throw new TypeError('LEBANON_WORKSPACE_CAPTURE_TIME_MUST_BE_CANONICAL_UTC');
  }
  if (eventEnvelopes !== null && !Array.isArray(eventEnvelopes)) {
    throw new TypeError('CANONICAL_EVENT_ENVELOPES_MUST_BE_ARRAY');
  }
  if (evidenceLedger !== null && eventEnvelopes !== null) {
    throw new TypeError('PROVIDE_ONE_TEMPORAL_EVIDENCE_SOURCE');
  }
  const canonicalProjection = eventEnvelopes !== null
    ? buildLebanonTemporalEvidenceProjection(eventEnvelopes)
    : null;
  let ledgerProjection = null;
  if (evidenceLedger !== null) {
    if (!evidenceLedger || !Array.isArray(evidenceLedger.events) || !Array.isArray(evidenceLedger.rejected)) {
      throw new TypeError('VALID_EVIDENCE_LEDGER_REQUIRED');
    }
    const normalizedLedger = createEvidenceLedger(evidenceLedger.events);
    ledgerProjection = buildLebanonEvidenceLedgerProjection({
      ...normalizedLedger,
      rejected: [...evidenceLedger.rejected, ...normalizedLedger.rejected],
    });
  }
  if (canonicalProjection !== null) {
    if (!canonicalProjection || canonicalProjection.region_id !== LEBANON_TWIN_REGION_ID
      || canonicalProjection.projection_type !== 'READ_ONLY_TEMPORAL_EVIDENCE'
      || canonicalProjection.operational_eligibility !== false
      || !Array.isArray(canonicalProjection.events)
      || !Array.isArray(canonicalProjection.rejected)) {
      throw new TypeError('TEMPORAL_PROJECTION_NOT_COMPATIBLE_OR_NOT_READ_ONLY');
    }
  }

  const buildingRegistry = buildBuildingRegistry([
    layers.microsoftBuildings || null,
    layers.osmBuildings || null,
  ]);
  const featureSets = Object.entries(layers)
    .filter(([, collection]) => featureCount(collection) > 0)
    .map(([layerKey, collection]) => ({
      layer_key: layerKey,
      feature_count: featureCount(collection),
      source_name: collection.metadata?.source || collection.metadata?.title || null,
      evidence_class: 'PUBLIC_REFERENCE',
      validation_state: 'UNVERIFIED',
    }));
  const sources = sourceManifest(layers);
  const totalFeatures = featureSets.reduce((sum, layer) => sum + layer.feature_count, 0);
  const geographicSnapshot = {
    schema_version: LEBANON_TWIN_WORKSPACE_VERSION,
    region_id: LEBANON_TWIN_REGION_ID,
    region_name: 'Lebanon, Missouri, United States',
    snapshot_id: snapshotId || 'lebanon-mo-' + capturedAt.replace(/[^0-9]/g, '').slice(0, 17),
    captured_at: capturedAt,
    coordinate_reference_system: 'EPSG:4326',
    vertical_datum: 'UNKNOWN',
    snapshot_scope: 'CURRENT_LOADED_LAYERS',
    feature_count: totalFeatures,
    feature_sets: featureSets,
    source_manifest: sources,
    building_registry: {
      record_count: buildingRegistry.records.length,
      quarantined_count: buildingRegistry.quarantined.length,
      geometry_validated: buildingRegistry.counts.geometry_validated,
      independently_validated: buildingRegistry.counts.independently_validated,
      persistence_authorized_records: buildingRegistry.counts.persistence_authorized_records,
    },
    quality: {
      status: 'NOT_ASSESSED',
      complete: false,
      operational_eligibility: false,
      reason: 'Reference layers have not undergone independent positional accuracy or completeness validation.',
    },
  };

  return Object.freeze({
    workspace_version: LEBANON_TWIN_WORKSPACE_VERSION,
    region_id: LEBANON_TWIN_REGION_ID,
    captured_at: capturedAt,
    geographic_snapshot: geographicSnapshot,
    building_registry: buildingRegistry,
    temporal_evidence: canonicalProjection
      ? {
          status: 'READ_ONLY_PROJECTION_ATTACHED',
          event_count: canonicalProjection.event_count,
          lebanon_declared_event_count: canonicalProjection.lebanon_declared_event_count,
          unassigned_event_count: canonicalProjection.unassigned_event_count,
          rejected_count: canonicalProjection.rejected.length,
          projection: canonicalProjection,
        }
      : ledgerProjection
        ? ledgerProjection
        : {
            status: 'NOT_CONNECTED',
            event_count: 0,
            reason: 'No canonical evidence ledger or event envelopes were supplied; no events were inferred or imported.',
          },
    storage_policy: 'IN_MEMORY_ONLY_NO_PERSISTENCE_OR_OFFLINE_CACHE',
    operational_eligibility: false,
    limitations: [
      'Geographic layers are reference data, not independently surveyed ground truth.',
      'Building registry identities remain source-scoped and are not deduplicated across providers.',
      'No building interiors, occupancy, live sensors, hazards, or predictions are created by this workspace.',
      'Temporal evidence is a read-only projection; source clocks, integrity labels, and unknowns are preserved, not independently validated here.',
      'Operator-declared region context is provenance metadata, not GPS-derived location or independent geographic ground truth.',
      'No persistence, offline caching, or operational use is authorized by this composition.',
    ],
  });
}
