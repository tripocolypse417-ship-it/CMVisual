import assert from 'node:assert/strict';
import { buildLebanonTemporalEvidenceProjection } from '../src/lib/lebanonTemporalEvidenceBridge.js';

const makeEvent = (overrides = {}) => ({
  event_id: '11111111-1111-4111-8111-111111111111',
  schema_version: '1.0.0',
  event_type: 'OBSERVATION',
  source: {
    source_id: 'android-a',
    source_type: 'ANDROID_SENSOR',
    adapter_id: 'native-sensor',
    adapter_version: '1.0.0',
  },
  timing: {
    observed_at: '2026-12-27T10:00:00Z',
    observed_clock_domain: 'UTC_UNIX',
    observed_monotonic_ns: null,
    received_at: '2026-12-27T10:00:01Z',
  },
  provenance: {
    evidence_class: 'MEASURED',
    integrity_state: 'CHECKSUMMED',
    collection_method: 'TEST_FIXTURE',
    parent_event_ids: [],
  },
  payload: {
    payload_schema: 'waveradar.test.observation.v1',
    data: { twin_region_id: 'lebanon-mo-us', value: 12 },
  },
  evidence: {
    raw_payload_ref: null,
    raw_payload_sha256: null,
    retention_class: 'DIAGNOSTIC',
    redaction_applied: false,
  },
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
  event_id: '22222222-2222-4222-8222-222222222222',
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
assert.equal(monoResult.events[0].observed_monotonic_ns, 987654321);
assert.equal(monoResult.events[0].envelope.timing.observed_monotonic_ns, 987654321);

const unassigned = makeEvent({
  event_id: '33333333-3333-4333-8333-333333333333',
  payload: { payload_schema: 'waveradar.test.observation.v1', data: { value: 1 } },
});
const unassignedResult = buildLebanonTemporalEvidenceProjection([unassigned]);
assert.equal(unassignedResult.unassigned_event_count, 1);
assert.equal(unassignedResult.lebanon_declared_event_count, 0);

const duplicateResult = buildLebanonTemporalEvidenceProjection([source, source]);
assert.equal(duplicateResult.event_count, 1);
assert.equal(duplicateResult.rejected[0].reason, 'DUPLICATE_EVENT_ID');

const malformed = makeEvent({
  event_id: '44444444-4444-4444-8444-444444444444',
  timing: { observed_at: null, observed_clock_domain: 'UTC_UNIX', received_at: 'not-a-date' },
});
const malformedResult = buildLebanonTemporalEvidenceProjection([malformed]);
assert.equal(malformedResult.event_count, 0);
assert.equal(malformedResult.rejected[0].reason, 'RECEIVED_AT_INVALID');

const badId = makeEvent({ event_id: 'evt-not-a-uuid' });
assert.equal(buildLebanonTemporalEvidenceProjection([badId]).rejected[0].reason, 'EVENT_ID_INVALID');

const badSource = makeEvent({ source: { source_id: 'android-a' } });
assert.equal(buildLebanonTemporalEvidenceProjection([badSource]).rejected[0].reason, 'SOURCE_INVALID');

const badPayload = makeEvent({ payload: { data: {} } });
assert.equal(buildLebanonTemporalEvidenceProjection([badPayload]).rejected[0].reason, 'PAYLOAD_INVALID');

const nonUtcWithWallTime = makeEvent({
  timing: { observed_at: '2026-12-27T10:00:00Z', observed_clock_domain: 'DEVICE_MONOTONIC', received_at: '2026-12-27T10:00:03Z' },
});
assert.equal(buildLebanonTemporalEvidenceProjection([nonUtcWithWallTime]).rejected[0].reason, 'NON_UTC_OBSERVED_AT_PRESENT');

const badDigest = makeEvent({ evidence: {
  raw_payload_ref: null, raw_payload_sha256: 'not-a-sha', retention_class: 'DIAGNOSTIC', redaction_applied: false,
} });
assert.equal(buildLebanonTemporalEvidenceProjection([badDigest]).rejected[0].reason, 'PAYLOAD_DIGEST_INVALID');

assert.throws(() => buildLebanonTemporalEvidenceProjection({}), /EVENTS_MUST_BE_ARRAY/);
console.log('Lebanon temporal evidence bridge: contract-aligned regression assertions passed');


// Timestamps must be unambiguous RFC 3339 instants with explicit offsets.
const localObserved = makeEvent({
  event_id: '55555555-5555-4555-8555-555555555555',
  timing: { observed_at: '2026-12-27T10:00:00', observed_clock_domain: 'UTC_UNIX', received_at: '2026-12-27T10:00:01Z' },
});
assert.equal(buildLebanonTemporalEvidenceProjection([localObserved]).rejected[0].reason, 'OBSERVED_AT_INVALID');

const dateOnlyReceipt = makeEvent({
  event_id: '66666666-6666-4666-8666-666666666666',
  timing: { observed_at: '2026-12-27T10:00:00Z', observed_clock_domain: 'UTC_UNIX', received_at: '2026-12-27' },
});
assert.equal(buildLebanonTemporalEvidenceProjection([dateOnlyReceipt]).rejected[0].reason, 'RECEIVED_AT_INVALID');

const invalidCalendarDate = makeEvent({
  event_id: '77777777-7777-4777-8777-777777777777',
  timing: { observed_at: '2026-02-30T10:00:00Z', observed_clock_domain: 'UTC_UNIX', received_at: '2026-12-27T10:00:01Z' },
});
assert.equal(buildLebanonTemporalEvidenceProjection([invalidCalendarDate]).rejected[0].reason, 'OBSERVED_AT_INVALID');

const explicitOffset = makeEvent({
  event_id: '88888888-8888-4888-8888-888888888888',
  timing: { observed_at: '2026-12-27T12:00:00+02:00', observed_clock_domain: 'UTC_UNIX', received_at: '2026-12-27T10:00:01Z' },
});
assert.equal(buildLebanonTemporalEvidenceProjection([explicitOffset]).events[0].timeline_at, '2026-12-27T10:00:00.000Z');


const fractionalUtc = makeEvent({
  event_id: '99999999-9999-4999-8999-999999999999',
  timing: { observed_at: '2026-12-27T10:00:00.123456789Z', observed_clock_domain: 'UTC_UNIX', received_at: '2026-12-27T10:00:01Z' },
});
assert.equal(buildLebanonTemporalEvidenceProjection([fractionalUtc]).events[0].timeline_at, '2026-12-27T10:00:00.123Z');

const negativeOffset = makeEvent({
  event_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  timing: { observed_at: '2026-12-27T05:00:00-05:00', observed_clock_domain: 'UTC_UNIX', received_at: '2026-12-27T10:00:01Z' },
});
assert.equal(buildLebanonTemporalEvidenceProjection([negativeOffset]).events[0].timeline_at, '2026-12-27T10:00:00.000Z');

const invalidOffset = makeEvent({
  event_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  timing: { observed_at: '2026-12-27T10:00:00+25:00', observed_clock_domain: 'UTC_UNIX', received_at: '2026-12-27T10:00:01Z' },
});
assert.equal(buildLebanonTemporalEvidenceProjection([invalidOffset]).rejected[0].reason, 'OBSERVED_AT_INVALID');

const invalidMinuteOffset = makeEvent({
  event_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  timing: { observed_at: '2026-12-27T10:00:00+02:60', observed_clock_domain: 'UTC_UNIX', received_at: '2026-12-27T10:00:01Z' },
});
assert.equal(buildLebanonTemporalEvidenceProjection([invalidMinuteOffset]).rejected[0].reason, 'OBSERVED_AT_INVALID');
