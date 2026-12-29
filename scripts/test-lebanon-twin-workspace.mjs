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
const injectedProjection = buildLebanonTwinWorkspace({
  layers: {},
  temporalProjection: {
    region_id: LEBANON_TWIN_REGION_ID,
    projection_type: 'READ_ONLY_TEMPORAL_EVIDENCE',
    operational_eligibility: false,
    event_count: 99,
    events: [{ event_id: 'untrusted-injected-event' }],
    rejected: [],
  },
  capturedAt: '2026-12-29T12:00:00.000Z',
});
assert.equal(injectedProjection.temporal_evidence.status, 'NOT_CONNECTED');
assert.equal(injectedProjection.temporal_evidence.event_count, 0);
assert.equal(workspace.operational_eligibility, false);
assert.equal(workspace.building_registry.records[0].rights_decisions.persistence.allowed, false);
assert.throws(() => buildLebanonTwinWorkspace({ layers: [], capturedAt: '2026-12-29T12:00:00.000Z' }), /LAYERS_MUST_BE_OBJECT/);
assert.throws(() => buildLebanonTwinWorkspace({ layers: {}, capturedAt: '2026-12-29' }), /CANONICAL_UTC/);
const sqliteLedger = {
  events: [
    {
      eventId: 'sqlite-lebanon', eventType: 'OBSERVATION', incidentId: 'incident-1',
      sourceId: 'device-1', capturedAt: Date.parse('2026-12-29T11:59:00.000Z'),
      receivedAt: Date.parse('2026-12-29T12:00:00.000Z'),
      clockDomain: 'UNIX_EPOCH_MILLISECONDS', evidenceClass: 'MEASURED',
      integrityState: 'UNASSESSED', sequence: 1, sourceEventIds: [],
      payload: { twin_region_id: LEBANON_TWIN_REGION_ID },
    },
    {
      eventId: 'sqlite-unassigned', eventType: 'OBSERVATION', incidentId: 'incident-1',
      sourceId: 'device-1', capturedAt: 123456, receivedAt: null,
      clockDomain: 'DEVICE_MONOTONIC', evidenceClass: 'UNKNOWN',
      integrityState: 'UNASSESSED', sequence: 2, sourceEventIds: [],
      payload: {},
    },
  ],
  rejected: [],
};
const sqliteWorkspace = buildLebanonTwinWorkspace({
  layers: {},
  evidenceLedger: sqliteLedger,
  capturedAt: '2026-12-29T12:00:00.000Z',
});
assert.equal(sqliteWorkspace.temporal_evidence.status, 'READ_ONLY_LEDGER_PROJECTION');
assert.equal(sqliteWorkspace.temporal_evidence.event_count, 2);
assert.equal(sqliteWorkspace.temporal_evidence.lebanon_declared_event_count, 1);
assert.equal(sqliteWorkspace.temporal_evidence.unassigned_event_count, 1);
assert.equal(sqliteWorkspace.operational_eligibility, false);
const malformedLedgerWorkspace = buildLebanonTwinWorkspace({
  layers: {},
  evidenceLedger: {
    events: [{ eventId: 'bad-event', incidentId: 'incident-1', eventType: 'NOT_A_LEDGER_EVENT' }],
    rejected: [],
  },
  capturedAt: '2026-12-29T12:00:00.000Z',
});
assert.equal(malformedLedgerWorkspace.temporal_evidence.event_count, 0);
assert.equal(malformedLedgerWorkspace.temporal_evidence.rejected_count, 1);
assert.throws(() => buildLebanonTwinWorkspace({
  layers: {}, evidenceLedger: sqliteLedger, eventEnvelopes: [],
  capturedAt: '2026-12-29T12:00:00.000Z',
}), /PROVIDE_ONE_TEMPORAL_EVIDENCE_SOURCE/);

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
const canonicalEnvelope = {
  schema_version: '1.0.0',
  event_id: '123e4567-e89b-42d3-a456-426614174000',
  event_type: 'OBSERVATION',
  source: { source_id: 'test-device', source_type: 'PHONE', adapter_id: 'test-adapter', adapter_version: '1.0.0' },
  timing: {
    observed_clock_domain: 'UTC_UNIX',
    observed_at: '2026-12-29T11:59:00.000Z',
    observed_monotonic_ns: null,
    received_at: '2026-12-29T12:00:00.000Z',
  },
  provenance: { evidence_class: 'MEASURED', integrity_state: 'UNASSESSED', collection_method: 'TEST_FIXTURE' },
  payload: { payload_schema: 'test.observation.v1', data: { twin_region_id: LEBANON_TWIN_REGION_ID } },
  evidence: { raw_payload_ref: null, raw_payload_sha256: null, retention_class: 'RESEARCH', redaction_applied: false },
};
const projectedCanonical = buildLebanonTwinWorkspace({
  layers: {},
  eventEnvelopes: [canonicalEnvelope, canonicalEnvelope],
  capturedAt: '2026-12-29T12:00:00.000Z',
});
assert.equal(projectedCanonical.temporal_evidence.event_count, 1);
assert.equal(projectedCanonical.temporal_evidence.lebanon_declared_event_count, 1);
assert.equal(projectedCanonical.temporal_evidence.rejected_count, 1);
assert.equal(projectedCanonical.temporal_evidence.projection.rejected[0].reason, 'DUPLICATE_EVENT_ID');
assert.equal(projectedCanonical.temporal_evidence.projection.events[0].region_scope, 'LEBANON_DECLARED');
assert.equal(projectedCanonical.temporal_evidence.projection.events[0].timeline_at, '2026-12-29T11:59:00.000Z');
assert.equal(projectedCanonical.operational_eligibility, false);

console.log('Lebanon twin workspace composition tests passed.');
