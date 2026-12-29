import assert from 'node:assert/strict';
import { buildLebanonTemporalEvidenceProjection } from '../src/lib/lebanonTemporalEvidenceBridge.js';

const base = {
  schema_version: '1.0.0',
  event_id: '123e4567-e89b-42d3-a456-426614174000',
  event_type: 'OBSERVATION',
  incident_id: null,
  source: { source_id: 'test-device', source_type: 'PHONE', adapter_id: 'test-adapter', adapter_version: '1.0.0' },
  timing: { observed_at: '2026-12-29T11:59:00.000Z', observed_clock_domain: 'UTC_UNIX', observed_monotonic_ns: null, received_at: '2026-12-29T12:00:00.000Z' },
  provenance: { evidence_class: 'MEASURED', integrity_state: 'UNASSESSED', collection_method: 'TEST_FIXTURE' },
  spatial: null,
  payload: { payload_schema: 'test.observation.v1', data: { twin_region_id: 'lebanon-mo-us' } },
  evidence: { raw_payload_ref: null, raw_payload_sha256: null, retention_class: 'RESEARCH', redaction_applied: false },
  quality: null,
};

const accepted = buildLebanonTemporalEvidenceProjection([base]);
assert.equal(accepted.event_count, 1);
assert.equal(accepted.lebanon_declared_event_count, 1);
assert.equal(accepted.events[0].timeline_at, '2026-12-29T11:59:00.000Z');
assert.equal(accepted.quality_status, 'NOT_ASSESSED');
assert.equal(accepted.operational_eligibility, false);
assert.ok(Object.isFrozen(accepted));
assert.ok(Object.isFrozen(accepted.events));
assert.ok(Object.isFrozen(accepted.events[0]));
assert.ok(Object.isFrozen(accepted.events[0].envelope));
assert.ok(Object.isFrozen(accepted.events[0].envelope.payload.data));
assert.throws(() => { accepted.events[0].envelope.payload.data.twin_region_id = 'other-region'; }, TypeError);

const badRetention = structuredClone(base);
badRetention.evidence.retention_class = 'TEST';
assert.equal(buildLebanonTemporalEvidenceProjection([badRetention]).rejected[0].reason, 'EVIDENCE_INVALID');

const missingObservedAt = structuredClone(base);
delete missingObservedAt.timing.observed_at;
assert.equal(buildLebanonTemporalEvidenceProjection([missingObservedAt]).rejected[0].reason, 'OBSERVED_AT_REQUIRED');

const unknownTopLevel = { ...base, invented_field: true };
assert.equal(buildLebanonTemporalEvidenceProjection([unknownTopLevel]).rejected[0].reason, 'EVENT_PROPERTIES_INVALID');

const duplicate = buildLebanonTemporalEvidenceProjection([base, base]);
assert.equal(duplicate.event_count, 1);
assert.equal(duplicate.rejected[0].reason, 'DUPLICATE_EVENT_ID');

const unassigned = structuredClone(base);
unassigned.payload.data = {};
assert.equal(buildLebanonTemporalEvidenceProjection([unassigned]).unassigned_event_count, 1);

const otherRegion = structuredClone(base);
otherRegion.payload.data.twin_region_id = 'other-region';
assert.equal(buildLebanonTemporalEvidenceProjection([otherRegion]).events[0].region_scope, 'OTHER_REGION');

const noFakeTimeline = structuredClone(base);
noFakeTimeline.timing.observed_clock_domain = 'DEVICE_MONOTONIC';
noFakeTimeline.timing.observed_at = null;
noFakeTimeline.timing.observed_monotonic_ns = 123;
assert.equal(buildLebanonTemporalEvidenceProjection([noFakeTimeline]).events[0].timeline_at, null);

console.log('Lebanon temporal bridge contract tests passed.');
