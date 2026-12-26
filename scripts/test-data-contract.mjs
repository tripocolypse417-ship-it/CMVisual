import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validateJsonSchema } from './waveradar-json-schema-validator.mjs';
import { normalizeObservation, normalizePrediction, normalizeState, DATA_STATE, EVIDENCE_CLASS } from '../src/lib/dataContract.js';

const now = Date.parse('2026-10-09T18:00:00.000Z');
const oldIso = '2020-01-02T03:04:05.000Z';
const currentIso = '2026-10-09T17:59:59.000Z';

// ISO timestamps are preserved and stale evidence remains stale.
const stale = normalizeObservation({ modality: 'CAMERA', observedAt: oldIso }, { now });
assert.equal(stale.timestamp, Date.parse(oldIso));
assert.equal(stale.observedAt, new Date(oldIso).toISOString());
assert.equal(stale.state, DATA_STATE.STALE);
assert.equal(stale.evidenceClass, EVIDENCE_CLASS.MEASURED);

// ISO timestamps and numeric milliseconds normalize consistently.
const current = normalizeObservation({ modality: 'CAMERA', observedAt: currentIso }, { now });
assert.equal(current.timestamp, Date.parse(currentIso));
assert.equal(current.state, DATA_STATE.CURRENT);
assert.equal(normalizeObservation({ modality: 'IMU', timestamp: now }, { now }).timestamp, now);

// Epoch seconds and numeric strings are converted to milliseconds.
const seconds = 1700000000;
assert.equal(normalizeObservation({ modality: 'IMU', timestamp: seconds }, { now }).timestamp, seconds * 1000);
assert.equal(normalizeObservation({ modality: 'IMU', timestamp: String(seconds) }, { now }).timestamp, seconds * 1000);

// Invalid explicit timestamps must not be silently replaced with the current time,
// even when legacy input explicitly claims CURRENT.
const invalid = normalizeObservation({ modality: 'CAMERA', observedAt: 'not-a-date', state: 'CURRENT' }, { now });
assert.equal(invalid.timestamp, null);
assert.equal(invalid.observedAt, null);
assert.equal(invalid.state, DATA_STATE.UNKNOWN);
assert.equal(normalizeState({ observedAt: 'not-a-date', state: 'CURRENT' }, { now }), DATA_STATE.UNKNOWN);

// Missing source timestamps are not replaced with processing time, even when
// legacy input claims CURRENT. Receive time is not measurement time.
const missingTime = normalizeObservation({ modality: 'CAMERA', state: 'CURRENT', bbox: { x: 0, y: 0, width: 10, height: 10 } }, { now });
assert.equal(missingTime.timestamp, null);
assert.equal(missingTime.observedAt, null);
assert.equal(missingTime.state, DATA_STATE.UNKNOWN);
assert.equal(normalizeState({ state: 'CURRENT' }, { now }), DATA_STATE.UNKNOWN);

// An explicit CURRENT label cannot override stale or future timestamp evidence.
const forcedCurrentStale = normalizeObservation({ modality: 'CAMERA', observedAt: oldIso, state: 'CURRENT' }, { now });
assert.equal(forcedCurrentStale.state, DATA_STATE.STALE);
const futureIso = '2026-10-09T18:01:00.000Z';
const futureCurrent = normalizeObservation({ modality: 'CAMERA', observedAt: futureIso, state: 'CURRENT' }, { now });
assert.equal(futureCurrent.state, DATA_STATE.UNKNOWN);

// Model forecasts remain predictions; camera observations remain measured.
const prediction = normalizePrediction({ id: 'forecast-1', observedAt: currentIso }, { now });
assert.equal(prediction.evidenceClass, EVIDENCE_CLASS.PREDICTED);
assert.equal(current.evidenceClass, EVIDENCE_CLASS.MEASURED);

// Canonical event-envelope JSON Schema is executable and rejects unknown fields.
const envelopeSchema = JSON.parse(fs.readFileSync('schemas/waveradar-event-envelope-v1.schema.json', 'utf8'));
const validEnvelope = {
  event_id: '123e4567-e89b-42d3-a456-426614174000',
  schema_version: '1.0.0',
  event_type: 'OBSERVATION',
  source: { source_id: 'fixture-source', source_type: 'SIMULATED_FIXTURE', adapter_id: 'contract-test', adapter_version: '1.0.0' },
  timing: { observed_at: '2026-12-26T12:00:00Z', observed_clock_domain: 'UTC_UNIX', received_at: '2026-12-26T12:00:01Z', clock_uncertainty_ms: 0 },
  provenance: { evidence_class: 'SIMULATED', integrity_state: 'UNASSESSED', collection_method: 'deterministic contract fixture', limitations: ['Not a physical measurement'] },
  payload: { payload_schema: 'test.observation.v1', data: { value: 1 } },
  evidence: { raw_payload_ref: null, raw_payload_sha256: null, retention_class: 'RESEARCH', redaction_applied: true }
};
assert.deepEqual(validateJsonSchema(validEnvelope, envelopeSchema), []);
const missingPayloadData = structuredClone(validEnvelope);
delete missingPayloadData.payload.data;
assert.ok(validateJsonSchema(missingPayloadData, envelopeSchema).some(e => e.path === '$.payload.data' && e.code === 'REQUIRED'));
const wrongPayloadType = structuredClone(validEnvelope);
wrongPayloadType.payload.data = [];
assert.ok(validateJsonSchema(wrongPayloadType, envelopeSchema).some(e => e.path === '$.payload.data' && e.code === 'TYPE_MISMATCH'));
const unknownTopLevel = structuredClone(validEnvelope);
unknownTopLevel.operationally_validated = true;
assert.ok(validateJsonSchema(unknownTopLevel, envelopeSchema).some(e => e.code === 'ADDITIONAL_PROPERTY'));
const unknownNested = structuredClone(validEnvelope);
unknownNested.source.unregistered_sensor_claim = 'verified';
assert.ok(validateJsonSchema(unknownNested, envelopeSchema).some(e => e.path === '$.source.unregistered_sensor_claim'));
const invalidUuid = structuredClone(validEnvelope);
invalidUuid.event_id = 'not-a-uuid';
assert.ok(validateJsonSchema(invalidUuid, envelopeSchema).some(e => e.code === 'UUID_FORMAT'));
const timezoneFree = structuredClone(validEnvelope);
timezoneFree.timing.observed_at = '2026-12-26T12:00:00';
assert.ok(validateJsonSchema(timezoneFree, envelopeSchema).some(e => e.code === 'DATE_TIME_FORMAT'));
const negativeUncertainty = structuredClone(validEnvelope);
negativeUncertainty.timing.clock_uncertainty_ms = -1;
assert.ok(validateJsonSchema(negativeUncertainty, envelopeSchema).some(e => e.path === '$.timing.clock_uncertainty_ms' && e.code === 'MINIMUM'));
const duplicateParents = structuredClone(validEnvelope);
duplicateParents.provenance.parent_event_ids = ['123e4567-e89b-42d3-a456-426614174000','123e4567-e89b-42d3-a456-426614174000'];
assert.ok(validateJsonSchema(duplicateParents, envelopeSchema).some(e => e.code === 'DUPLICATE_ITEMS'));
const invalidDigest = structuredClone(validEnvelope);
invalidDigest.evidence.raw_payload_sha256 = 'not-a-sha256';
assert.ok(validateJsonSchema(invalidDigest, envelopeSchema).some(e => e.code === 'PATTERN_MISMATCH'));
assert.throws(() => validateJsonSchema({}, { type: 'object', unsupportedKeyword: true }), /UNSUPPORTED_SCHEMA_KEYWORD/);
const unsupportedOptionalBranch = structuredClone(envelopeSchema);
unsupportedOptionalBranch.properties.spatial.patternProperties = {};
assert.throws(() => validateJsonSchema(validEnvelope, unsupportedOptionalBranch), /UNSUPPORTED_SCHEMA_KEYWORD/);

console.log('WaveRadar timestamp/evidence + canonical envelope contract tests: PASS');
