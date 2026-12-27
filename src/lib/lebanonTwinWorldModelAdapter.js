import { TWIN_METHOD_VERSION } from './lebanonDigitalTwin.js';

export const LEBANON_TWIN_REGION_ID = 'lebanon-mo-us';

function featuresOf(collection) {
  return Array.isArray(collection?.features) ? collection.features : [];
}

function sourceManifestFromLayers(layers) {
  const sources = new Map();
  Object.entries(layers).forEach(([layerKey, collection]) => {
    featuresOf(collection).forEach(feature => {
      const source = feature?.properties?._twin;
      if (!source?.sourceId) return;
      if (!sources.has(source.sourceId)) {
        sources.set(source.sourceId, {
          source_id: source.sourceId,
          source_name: source.sourceName || 'Unknown source',
          source_url: source.sourceUrl || null,
          evidence_class: source.evidenceClass || 'UNKNOWN',
          source_last_edit_at: source.sourceLastEditAt || null,
          retrieved_at: source.retrievedAt || null,
          method_version: source.methodVersion || TWIN_METHOD_VERSION,
          layer_keys: [layerKey],
        });
      } else {
        const existing = sources.get(source.sourceId);
        if (!existing.layer_keys.includes(layerKey)) existing.layer_keys.push(layerKey);
      }
    });
  });
  return [...sources.values()];
}

export function buildLebanonWorldModelSnapshot({ layers = {}, capturedAt = new Date().toISOString(), snapshotId } = {}) {
  const featureSets = Object.entries(layers)
    .map(([layerKey, collection]) => ({
      layer_key: layerKey,
      feature_count: featuresOf(collection).length,
      features: featuresOf(collection),
    }))
    .filter(layer => layer.feature_count > 0);
  const sourceManifest = sourceManifestFromLayers(layers);
  const featureCount = featureSets.reduce((sum, layer) => sum + layer.feature_count, 0);
  const id = snapshotId || ('lebanon-mo-' + capturedAt.replace(/[^0-9]/g, '').slice(0, 17));

  const geographicReference = {
    schema_version: '1.0.0',
    region_id: LEBANON_TWIN_REGION_ID,
    region_name: 'Lebanon, Missouri, United States',
    snapshot_id: id,
    snapshot_scope: 'CURRENT_VIEWPORT',
    captured_at: capturedAt,
    coordinate_reference_system: 'EPSG:4326',
    vertical_datum: 'UNKNOWN',
    feature_count: featureCount,
    feature_sets: featureSets,
    limitations: [
      'Public geographic reference data is not independently surveyed ground truth.',
      'Building height, floor count and interior geometry remain unknown unless explicitly source-tagged.',
      'No live sensor, occupancy, incident, hazard or prediction state is included.',
      'The snapshot covers only the currently loaded map viewport and layers.',
    ],
  };

  const quality = {
    status: 'NOT_ASSESSED',
    complete: false,
    feature_count: featureCount,
    source_count: sourceManifest.length,
    reason: 'Reference-only geographic snapshot; no independent accuracy or completeness validation has been performed.',
    missing_operational_layers: ['LIVE_SENSORS', 'INCIDENTS', 'HAZARDS', 'PREDICTIONS', 'BUILDING_INTERIORS'],
  };

  const provenance = {
    evidence_class: 'PUBLIC_REFERENCE',
    integrity_state: 'UNASSESSED',
    collection_method: 'READ_ONLY_PUBLIC_GIS_AND_OPENSTREETMAP_VIEWPORT_QUERY',
    method_version: TWIN_METHOD_VERSION,
    sources: sourceManifest,
  };

  return {
    session_id: 'twin:' + LEBANON_TWIN_REGION_ID,
    captured_at: capturedAt,
    coordinate_system: 'EPSG:4326',
    measured_json: JSON.stringify([]),
    historical_json: JSON.stringify([]),
    predicted_json: JSON.stringify([]),
    hazards_json: JSON.stringify([]),
    quality_json: JSON.stringify(quality),
    provenance_json: JSON.stringify(provenance),
    policy_version: 'waveradar-evidence-policy-v1',
    method_version: TWIN_METHOD_VERSION,
    twin_region_id: LEBANON_TWIN_REGION_ID,
    twin_snapshot_id: id,
    coordinate_reference_system: 'EPSG:4326',
    vertical_datum: 'UNKNOWN',
    geographic_reference_json: JSON.stringify(geographicReference),
    source_manifest_json: JSON.stringify(sourceManifest),
  };
}
