import assert from 'node:assert/strict';
import { toKnownPointEvidenceEvent, toPhysicalValidationEvidenceEvent } from '../src/lib/physicalValidationJournal.js';

const sample = {
  capturedAt: '2026-11-17T12:00:00.250Z',
  evidenceClass: 'UNKNOWN',
  evidenceByField: {
    motionAxes: { evidenceClass: 'MEASURED', value: { x: 1, y: 2, z: 3 } },
    motionMagnitude: { evidenceClass: 'DERIVED', value: 0.2 },
    moving: { evidenceClass: 'INFERRED', value: true },
  },
};
const event = toPhysicalValidationEvidenceEvent({
  sample, deviceId: 'device-local-1', sessionId: 'session-1', sequence: 1,
  receivedAt: '2026-11-17T12:00:00.300Z',
});
assert.equal(event.eventType, 'OBSERVATION');
assert.equal(event.evidenceClass, 'UNKNOWN');
assert.equal(event.capturedAt, Date.parse(sample.capturedAt));
assert.equal(event.receivedAt, Date.parse('2026-11-17T12:00:00.300Z'));
assert.notEqual(event.capturedAt, event.receivedAt);
assert.equal(event.clockDomain, 'UNIX_EPOCH_MILLISECONDS');
assert.equal(event.payload.evidenceByField.motionAxes.evidenceClass, 'MEASURED');
assert.equal(event.payload.evidenceByField.motionMagnitude.evidenceClass, 'DERIVED');
assert.equal(event.payload.evidenceByField.moving.evidenceClass, 'INFERRED');
assert.equal(event.provenance.localSequence, 1);
assert.equal(event.payload.twin_region_id, undefined);
const lebanonDeclared = toPhysicalValidationEvidenceEvent({
  sample, deviceId: 'device-local-1', sessionId: 'session-2', sequence: 1,
  receivedAt: '2026-11-17T12:00:00.300Z', regionId: 'lebanon-mo-us',
});
assert.equal(lebanonDeclared.payload.twin_region_id, 'lebanon-mo-us');
assert.equal(lebanonDeclared.payload.region_assignment_method, 'OPERATOR_DECLARED');
assert.throws(() => toPhysicalValidationEvidenceEvent({
  sample, deviceId: 'device-local-1', sessionId: 'session-3', sequence: 1, regionId: 'unknown-region',
}), /unsupported regionId/);
const unknownTime = toPhysicalValidationEvidenceEvent({
  sample: { capturedAt: null }, deviceId: 'd', sessionId: 's', sequence: 2,
  receivedAt: null,
});
assert.equal(unknownTime.capturedAt, null);
assert.equal(unknownTime.receivedAt, null);
assert.throws(() => toPhysicalValidationEvidenceEvent({ sample, deviceId: '', sessionId: 's', sequence: 1 }), /deviceId/);
assert.throws(() => toPhysicalValidationEvidenceEvent({ sample, deviceId: 'd', sessionId: 's', sequence: 0 }), /positive integer/);
const knownPointCheck = {
  checkId: 'known-point-1',
  referenceName: 'Survey mark A',
  referenceDistanceMeters: 10,
  observedDistanceMeters: 10.4,
  absoluteDistanceErrorMeters: 0.4,
  referenceBearingDegrees: 90,
  observedBearingDegrees: 92,
  absoluteBearingErrorDegrees: 2,
  deviceId: 'device-local-1',
  recordedAt: '2026-11-17T12:05:00.000Z',
  evidenceClass: 'OPERATOR_ENTERED_KNOWN_POINT_COMPARISON',
  calibrationStatus: 'UNVERIFIED_REVIEW_REQUIRED',
};
const knownPointEvent = toKnownPointEvidenceEvent({
  check: knownPointCheck, deviceId: 'device-local-1', sessionId: 'session-4',
  sequence: 3, receivedAt: '2026-11-17T12:05:00.100Z', regionId: 'lebanon-mo-us',
});
assert.equal(knownPointEvent.eventType, 'OBSERVATION');
assert.equal(knownPointEvent.evidenceClass, 'UNKNOWN');
assert.equal(knownPointEvent.capturedAt, Date.parse(knownPointCheck.recordedAt));
assert.equal(knownPointEvent.receivedAt, Date.parse('2026-11-17T12:05:00.100Z'));
assert.equal(knownPointEvent.payload.event_kind, 'KNOWN_POINT_COMPARISON');
assert.equal(knownPointEvent.payload.calibrationStatus, 'UNVERIFIED_REVIEW_REQUIRED');
assert.equal(knownPointEvent.payload.twin_region_id, 'lebanon-mo-us');
assert.equal(knownPointEvent.payload.region_assignment_method, 'OPERATOR_DECLARED');
const unassignedKnownPoint = toKnownPointEvidenceEvent({
  check: knownPointCheck, deviceId: 'device-local-1', sessionId: 'session-5', sequence: 1,
});
assert.equal(unassignedKnownPoint.payload.twin_region_id, undefined);
assert.throws(() => toKnownPointEvidenceEvent({
  check: knownPointCheck, deviceId: 'device-local-1', sessionId: 'session-6', sequence: 1, regionId: 'elsewhere',
}), /unsupported regionId/);

console.log('WaveRadar physical-validation evidence journal mapping: PASS');
