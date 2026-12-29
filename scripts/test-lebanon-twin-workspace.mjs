import assert from 'node:assert/strict';
import { buildLebanonTwinWorkspace, LEBANON_TWIN_REGION_ID } from '../src/lib/lebanonTwinWorkspace.js';

const polygon = {
  type: 'Polygon',
  coordinates: [[[-92.66,37.64],[-92.65,37.64],[-92.65,37.65],[-92.66,37.65],[-92.66,37.64]]],
};
const layer = {
  metadata: {
    source: 'Test public building source',
    source_id: 'test-source',
    license: 'UNKNOWN',
    rights_state: 'UNKNOWN',
    persistence_allowed: false,
    retrieved_at: '2026-12-29T00:00:00.000Z',
  },
  features: [{
    type: 'Feature',
    id: 'building-1',
    geometry: structuredClone(polygon),
    properties: { source_id: 'building-1' },
  }],
};

const workspace = buildLebanonTwinWorkspace({
  layers: { microsoftBuildings: layer },
  capturedAt: '2026-12-29T12:00:00.000Z',
});
assert.equal(workspace.region_id, LEBANON_TWIN_REGION_ID);
assert.equal(workspace.geographic_snapshot.feature_count, 1);
assert.equal(workspace.geographic_snapshot.building_registry.record_count, 1);
assert.equal(workspace.geographic_snapshot.building_registry.geometry_validated, 0);
assert.equal(workspace.geographic_snapshot.quality.status, 'NOT_ASSESSED');
assert.equal(workspace.temporal_evidence.status, 'NOT_CONNECTED');
assert.equal(workspace.operational_eligibility, false);
assert.equal(workspace.building_registry.records[0].rights_decisions.persistence.allowed, false);
assert.throws(() => buildLebanonTwinWorkspace({ layers: [], capturedAt: '2026-12-29T12:00:00.000Z' }), /LAYERS_MUST_BE_OBJECT/);
assert.throws(() => buildLebanonTwinWorkspace({ layers: {}, capturedAt: '2026-12-29' }), /CANONICAL_UTC/);
assert.throws(() => buildLebanonTwinWorkspace({
  layers: {},
  capturedAt: '2026-12-29T12:00:00.000Z',
  temporalProjection: { region_id: LEBANON_TWIN_REGION_ID, operational_eligibility: true, events: [], rejected: [] },
}), /NOT_COMPATIBLE_OR_NOT_READ_ONLY/);

const temporal = {
  region_id: LEBANON_TWIN_REGION_ID,
  projection_type: 'READ_ONLY_TEMPORAL_EVIDENCE',
  operational_eligibility: false,
  event_count: 2,
  lebanon_declared_event_count: 1,
  unassigned_event_count: 1,
  events: [],
  rejected: [],
};
const attached = buildLebanonTwinWorkspace({
  layers: {},
  temporalProjection: temporal,
  capturedAt: '2026-12-29T12:00:00.000Z',
});
assert.equal(attached.temporal_evidence.status, 'READ_ONLY_PROJECTION_ATTACHED');
assert.equal(attached.temporal_evidence.event_count, 2);


const emptyCanonical = buildLebanonTwinWorkspace({
  layers: {},
  eventEnvelopes: [],
  capturedAt: '2026-12-29T12:00:00.000Z',
});
assert.equal(emptyCanonical.temporal_evidence.status, 'READ_ONLY_PROJECTION_ATTACHED');
assert.equal(emptyCanonical.temporal_evidence.event_count, 0);
assert.equal(emptyCanonical.temporal_evidence.rejected_count, 0);
assert.throws(() => buildLebanonTwinWorkspace({
  layers: {},
  eventEnvelopes: {},
  capturedAt: '2026-12-29T12:00:00.000Z',
}), /EVENT_ENVELOPES_MUST_BE_ARRAY/);
assert.throws(() => buildLebanonTwinWorkspace({
  layers: {},
  eventEnvelopes: [],
  temporalProjection: temporal,
  capturedAt: '2026-12-29T12:00:00.000Z',
}), /SUPPLY_EVENT_ENVELOPES_OR_TEMPORAL_PROJECTION_NOT_BOTH/);

console.log('Lebanon twin workspace composition tests passed.');
