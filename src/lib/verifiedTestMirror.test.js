import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluateMirrorBatch, evaluateMirrorEvent, sha256CanonicalJson } from './verifiedTestMirror.js';

function event(overrides = {}) {
  const data = { temperatureC: 21.5, sourceSequence: 7 };
  return {
    event_id: 'mirror-fixture-001',
    schema_version: '1.0.0',
    event_type: 'OBSERVATION',
    source: { source_id: 'fixture-sensor', source_type: 'TEST_FIXTURE', adapter_id: 'mirror-test', adapter_version: '1.0.0' },
    timing: { observed_at: '2026-12-26T12:00:00.000Z', observed_clock_domain: 'UTC_UNIX', received_at: '2026-12-26T12:00:00.010Z' },
    provenance: { evidence_class: 'MEASURED', integrity_state: 'VERIFIED', collection_method: 'UNIT_TEST_FIXTURE' },
    payload: { payload_schema: 'waveradar.test.fixture.v1', data },
    evidence: { raw_payload_ref: 'test-fixture://mirror/001', raw_payload_sha256: sha256CanonicalJson(data), retention_class: 'RESEARCH', redaction_applied: false },
    ...overrides,
  };
}

describe('WaveRadar verified test mirror', () => {
  it('passes structural, provenance, time and digest gates without claiming operational readiness', () => {
    const result = evaluateMirrorEvent(event());
    assert.equal(result.status, 'PASS');
    assert.equal(result.digestVerified, true);
    assert.equal(result.operationalEligible, false);
    assert.ok(result.claimsProhibited.includes('sensor_accuracy'));
  });
  it('blocks simulated evidence from being treated as measured truth', () => {
    const fixture = event({ provenance: { evidence_class: 'SIMULATED', integrity_state: 'VERIFIED', collection_method: 'SIMULATION' } });
    assert.equal(evaluateMirrorEvent(fixture).status, 'BLOCKED');
  });
  it('blocks missing source time and unknown clock domain', () => {
    const fixture = event({ timing: { observed_at: null, observed_clock_domain: 'UNKNOWN', received_at: '2026-12-26T12:00:00Z' } });
    const result = evaluateMirrorEvent(fixture);
    assert.equal(result.status, 'BLOCKED');
    assert.ok(result.blockers.includes('SOURCE_OBSERVATION_TIME_UNAVAILABLE'));
  });
  it('rejects tampered payloads', () => {
    const fixture = event();
    fixture.payload.data.temperatureC = 99;
    const result = evaluateMirrorEvent(fixture);
    assert.equal(result.status, 'REJECTED');
    assert.ok(result.errors.includes('RAW_PAYLOAD_DIGEST_MISMATCH'));
  });
  it('rejects incomplete source identity and malformed event types', () => {
    const result = evaluateMirrorEvent(event({ event_type: 'MAGIC', source: {} }));
    assert.equal(result.status, 'REJECTED');
    assert.ok(result.errors.includes('EVENT_TYPE_UNSUPPORTED'));
    assert.ok(result.errors.includes('SOURCE_IDENTITY_INCOMPLETE'));
  });
  it('summarizes mixed batches without converting blocked evidence to a pass', () => {
    const report = evaluateMirrorBatch([event(), event({ provenance: { evidence_class: 'SIMULATED', integrity_state: 'VERIFIED', collection_method: 'SIMULATION' } })]);
    assert.equal(report.status, 'BLOCKED');
    assert.equal(report.pass, 1);
    assert.equal(report.blocked, 1);
    assert.equal(report.operationalEligible, 0);
  });
});
