import assert from 'node:assert/strict';
import { buildLebanonTemporalEvidenceProjection } from '../src/lib/lebanonTemporalEvidenceBridge.js';

const makeEvent = (overrides = {}) => ({
  event_id: 'evt-001',
  schema_version: '1.0.0',
  event_type: 'OBSERVATION',
  source: { source_id: 'android-a' },
  timing: {
    observed_at: '2026-12-27T10:00:00Z',
    observed_clock_domain: 'UTC_UNIX',
    received_at: '2026-12-27T10:00:01Z',
  },
  provenance: {
    evidence_class: 'MEASURED',
    integrity_state: 'CHECKSUMMED',
    collection_method: 'TEST_FIXTURE',
    parent_event_ids: [],
  },
  payload: { data: { twin_region_id: 'lebanon-mo-us', value: 12 } },
  evidence: { raw_payload_ref: null, raw_payload_sha256: null },
  ...overrides,
});

const source = makeEvent();
const original = JSON.stringify(source);
const projection = buildLebanonTemporalEvidenceProjection([source]);

assert.equal(projection.region_id, 'lebanon-mo-us');
assert.equal(projection.event_count, 1);
assert.equal(projection.lebanon_declared_event_count, 1);
assert.equal(projection.events[0].timeline_at, '2026-12-27T10:00:00.000Z');
assert.equal(projection.events[0].integrity_state, 'CHECKSUMMED');
assert.equal(projection.quality_status, 'NOT_ASSESSED');
assert.equal(projection.operational_eligibility, false);
assert.equal(JSON.stringify(source), original, 'source envelope must remain unchanged');

const monotonic = makeEvent({
  event_id: 'evt-002',
  timing: {
    observed_at: null,
    observed_monotonic_ns: 987654321,
    observed_clock_domain: 'DEVICE_MONOTONIC',
    received_at: '2026-12-27T10:00:02Z',
  },
});
const monoResult = buildLebanonTemporalEvidenceProjection([monotonic]);
assert.equal(monoResult.events[0].timeline_at, null);
assert.equal(monoResult.events[0].observed_at, null);
assert.equal(monoResult.events[0].envelope.timing.observed_monotonic_ns, 987654321);

const unassigned = makeEvent({ event_id: 'evt-003', payload: { data: { value: 1 } } });
const unassignedResult = buildLebanonTemporalEvidenceProjection([unassigned]);
assert.equal(unassignedResult.unassigned_event_count, 1);
assert.equal(unassignedResult.lebanon_declared_event_count, 0);

const duplicateResult = buildLebanonTemporalEvidenceProjection([source, source]);
assert.equal(duplicateResult.event_count, 1);
assert.equal(duplicateResult.rejected[0].reason, 'DUPLICATE_EVENT_ID');

const malformed = makeEvent({ event_id: 'evt-004', timing: { received_at: 'not-a-date', observed_clock_domain: 'UTC_UNIX' } });
const malformedResult = buildLebanonTemporalEvidenceProjection([malformed]);
assert.equal(malformedResult.event_count, 0);
assert.equal(malformedResult.rejected[0].reason, 'RECEIVED_AT_INVALID');

assert.throws(() => buildLebanonTemporalEvidenceProjection({}), /EVENTS_MUST_BE_ARRAY/);
console.log('Lebanon temporal evidence bridge: 14 assertions passed');
