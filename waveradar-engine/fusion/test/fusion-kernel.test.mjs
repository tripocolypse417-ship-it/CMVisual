import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fuseIncidentEvents } from '../src/fusion-kernel.mjs';

const NOW = Date.parse('2026-12-27T08:00:00.000Z');
let digestCounter = 1;
function event(overrides = {}) {
  const n = digestCounter++;
  return {
    event_id: '00000000-0000-4000-8000-' + n.toString(16).padStart(12, '0'),
    schema_version: '1.0.0',
    event_type: 'OBSERVATION',
    incident_id: 'incident-1',
    source: {
      source_id: 'adapter-source-' + n,
      device_id: 'device-' + n,
      source_type: 'TEST_SENSOR',
      adapter_id: 'test-fixture',
      adapter_version: '1.0.0'
    },
    timing: {
      observed_at: '2026-12-27T07:59:50.000Z',
      observed_clock_domain: 'UTC_UNIX',
      received_at: '2026-12-27T07:59:51.000Z',
      clock_uncertainty_ms: 10
    },
    provenance: {
      evidence_class: 'MEASURED',
      integrity_state: 'VERIFIED',
      collection_method: 'synthetic unit-test fixture',
      limitations: ['Synthetic test data; not a physical measurement']
    },
    payload: {
      payload_schema: 'test.assertion.v1',
      data: { assertion: { subject_id: 'room-1', predicate: 'hazard_state', value: 'PRESENT' } }
    },
    evidence: {
      raw_payload_ref: 'test-fixture://' + n,
      raw_payload_sha256: n.toString(16).padStart(64, '0'),
      retention_class: 'RESEARCH',
      redaction_applied: true
    },
    ...overrides
  };
}
const fuse = rows => fuseIncidentEvents(rows, { now: NOW });

describe('WaveRadar deterministic fusion kernel', () => {
  it('reports multi-source support without claiming independence or truth', () => {
    const result = fuse([event(), event()]);
    assert.equal(result.status, 'EVALUATED');
    assert.equal(result.results[0].status, 'MULTI_SOURCE_SUPPORT');
    assert.equal(result.results[0].distinct_source_identities_supporting_value, 2);
    assert.equal(result.results[0].source_independence, 'NOT_ESTABLISHED_BY_IDENTITY_DIFFERENCE');
    assert.equal(result.results[0].confidence, null);
    assert.equal(result.operational_eligible, false);
  });

  it('does not inflate support for multiple adapters on the same physical device', () => {
    const a = event();
    const b = event({ source: { ...event().source, device_id: a.source.device_id } });
    const result = fuse([a, b]);
    assert.equal(result.results[0].status, 'SINGLE_SOURCE_ONLY');
    assert.equal(result.results[0].distinct_source_identities_supporting_value, 1);
  });

  it('surfaces contradictory assertions and selects no winning value', () => {
    const a = event();
    const b = event({ payload: { payload_schema: 'test.assertion.v1', data: {
      assertion: { subject_id: 'room-1', predicate: 'hazard_state', value: 'ABSENT' }
    } } });
    const result = fuse([a, b]);
    assert.equal(result.results[0].status, 'CONFLICTED');
    assert.equal(result.results[0].value, null);
    assert.equal(result.results[0].conflict_values.length, 2);
  });

  it('rejects simulated evidence rather than treating fixtures as observations', () => {
    const result = fuse([event({ provenance: {
      evidence_class: 'SIMULATED', integrity_state: 'VERIFIED',
      collection_method: 'synthetic test', limitations: ['Not measured']
    } })]);
    assert.equal(result.status, 'BLOCKED');
    assert.ok(result.rejected[0].reasons.some(x => x.code === 'EVIDENCE_CLASS_NOT_ELIGIBLE'));
  });

  it('rejects unverified integrity, stale timestamps, and unreconciled clocks', () => {
    const unverified = event({ provenance: { evidence_class: 'MEASURED', integrity_state: 'UNASSESSED', collection_method: 'fixture' } });
    const stale = event({ timing: { ...event().timing, observed_at: '2026-12-27T07:00:00.000Z' } });
    const clock = event({ timing: { ...event().timing, observed_clock_domain: 'REMOTE_CLOCK' } });
    const result = fuse([unverified, stale, clock]);
    assert.equal(result.accepted_count, 0);
    assert.equal(result.rejected_count, 3);
    assert.ok(result.rejected.some(x => x.reasons.some(y => y.code === 'INTEGRITY_NOT_VERIFIED')));
    assert.ok(result.rejected.some(x => x.reasons.some(y => y.code === 'OBSERVATION_STALE')));
    assert.ok(result.rejected.some(x => x.reasons.some(y => y.code === 'UNRECONCILED_CLOCK_DOMAIN')));
  });

  it('rejects duplicate event IDs and duplicate raw-payload digests', () => {
    const a = event();
    const duplicateId = { ...event(), event_id: a.event_id };
    const duplicateDigest = { ...event(), evidence: { ...event().evidence, raw_payload_sha256: a.evidence.raw_payload_sha256 } };
    const result = fuse([a, duplicateId, duplicateDigest]);
    assert.equal(result.accepted_count, 1);
    assert.ok(result.rejected.some(x => x.reasons.some(y => y.code === 'DUPLICATE_EVENT_ID')));
    assert.ok(result.rejected.some(x => x.reasons.some(y => y.code === 'DUPLICATE_RAW_PAYLOAD_DIGEST')));
  });

  it('rejects missing time, source identity, payload reference, and typed assertion', () => {
    const bad = event({
      source: { source_id: '', device_id: null },
      timing: { observed_at: null, received_at: null, observed_clock_domain: 'UNKNOWN', clock_uncertainty_ms: null },
      evidence: { raw_payload_ref: null, raw_payload_sha256: null },
      payload: { payload_schema: 'test.assertion.v1', data: {} }
    });
    const result = fuse([bad]);
    const codes = new Set(result.rejected[0].reasons.map(x => x.code));
    for (const code of ['SOURCE_ID_REQUIRED','SOURCE_IDENTITY_UNAVAILABLE','EVENT_ID_INVALID_OR_MISSING','VALID_OBSERVED_AT_REQUIRED',
      'VALID_RECEIVED_AT_REQUIRED','UNRECONCILED_CLOCK_DOMAIN','CLOCK_UNCERTAINTY_OUT_OF_POLICY',
      'RAW_PAYLOAD_REFERENCE_REQUIRED','RAW_PAYLOAD_SHA256_REQUIRED','TYPED_ASSERTION_REQUIRED']) {
      assert.ok(codes.has(code), 'missing expected reason ' + code);
    }
  });

  it('does not merge assertions across incident or predicate boundaries', () => {
    const a = event();
    const b = event({ incident_id: 'incident-2' });
    const c = event({ payload: { payload_schema: 'test.assertion.v1', data: {
      assertion: { subject_id: 'room-1', predicate: 'temperature_c', value: 42 }
    } } });
    const result = fuse([a, b, c]);
    assert.equal(result.results.length, 3);
  });

  it('fails closed for invalid configuration and never authorizes operations', () => {
    assert.throws(() => fuseIncidentEvents({}, { now: NOW }), /EVENTS_MUST_BE_ARRAY/);
    assert.throws(() => fuseIncidentEvents([], { now: 'not-a-time' }), /VALID_NOW_REQUIRED/);
    assert.equal(fuse([]).operational_eligible, false);
  });
});
