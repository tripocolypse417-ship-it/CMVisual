import { parseTimestamp } from './dataContract.js';

/**
 * Wrap one mixed physical-validation sample as an UNKNOWN-envelope observation.
 * Per-field classifications remain authoritative inside payload.evidenceByField.
 */
export function toPhysicalValidationEvidenceEvent({
  sample,
  deviceId,
  sessionId,
  sequence,
  receivedAt = Date.now(),
  regionId = null,
}) {
  if (!sample || typeof sample !== 'object' || Array.isArray(sample)) throw new TypeError('sample is required');
  if (typeof deviceId !== 'string' || !deviceId.trim()) throw new TypeError('deviceId is required');
  if (typeof sessionId !== 'string' || !sessionId.trim()) throw new TypeError('sessionId is required');
  if (!Number.isSafeInteger(sequence) || sequence < 1) throw new TypeError('sequence must be a positive integer');
  const capturedAt = parseTimestamp(sample.capturedAt ?? sample.at);
  const received = parseTimestamp(receivedAt);
  if (regionId !== null && regionId !== 'lebanon-mo-us') throw new TypeError('unsupported regionId');
  return {
    schemaVersion: 'waveradar-evidence-event-v1',
    eventId: `physical-validation:${sessionId}:${sequence}`,
    incidentId: `validation:${sessionId}`,
    eventType: 'OBSERVATION',
    sourceId: deviceId,
    capturedAt,
    receivedAt: received,
    clockDomain: 'UNIX_EPOCH_MILLISECONDS',
    sequence,
    evidenceClass: 'UNKNOWN',
    integrityState: 'UNASSESSED',
    coordinateFrame: sample.location ? 'WGS84' : null,
    calibrationRef: null,
    rawEvidenceRef: null,
    rawEvidenceHash: null,
    sourceEventIds: [],
    hypothesisGroupId: null,
    hypothesisStatus: null,
    payload: regionId
      ? { ...sample, twin_region_id: regionId, region_assignment_method: 'OPERATOR_DECLARED' }
      : sample,
    provenance: {
      source: 'WaveRadar PhysicalValidation',
      sessionId,
      deviceId,
      localSequence: sequence,
      timestampSemantics: 'capture and receipt are separately recorded; neither is a spatial ground-truth timebase',
    },
  };
}


/**
 * Persist an operator-entered known-point comparison as a separate observation.
 * It is not promoted to ground truth or calibration evidence.
 */
export function toKnownPointEvidenceEvent({
  check,
  deviceId,
  sessionId,
  sequence,
  receivedAt = Date.now(),
  regionId = null,
}) {
  if (!check || typeof check !== 'object' || Array.isArray(check)) throw new TypeError('check is required');
  if (typeof check.checkId !== 'string' || !check.checkId.trim()) throw new TypeError('checkId is required');
  if (typeof deviceId !== 'string' || !deviceId.trim()) throw new TypeError('deviceId is required');
  if (typeof sessionId !== 'string' || !sessionId.trim()) throw new TypeError('sessionId is required');
  if (!Number.isSafeInteger(sequence) || sequence < 1) throw new TypeError('sequence must be a positive integer');
  if (regionId !== null && regionId !== 'lebanon-mo-us') throw new TypeError('unsupported regionId');
  const capturedAt = parseTimestamp(check.recordedAt);
  const received = parseTimestamp(receivedAt);
  const payload = {
    ...check,
    event_kind: 'KNOWN_POINT_COMPARISON',
    ...(regionId ? { twin_region_id: regionId, region_assignment_method: 'OPERATOR_DECLARED' } : {}),
  };
  return {
    schemaVersion: 'waveradar-evidence-event-v1',
    eventId: `known-point:${sessionId}:${sequence}`,
    incidentId: `validation:${sessionId}`,
    eventType: 'OBSERVATION',
    sourceId: deviceId,
    capturedAt,
    receivedAt: received,
    clockDomain: 'UNIX_EPOCH_MILLISECONDS',
    sequence,
    evidenceClass: 'UNKNOWN',
    integrityState: 'UNASSESSED',
    coordinateFrame: null,
    calibrationRef: null,
    rawEvidenceRef: null,
    rawEvidenceHash: null,
    sourceEventIds: [],
    hypothesisGroupId: null,
    hypothesisStatus: null,
    payload,
    provenance: {
      source: 'WaveRadar PhysicalValidation Known Point',
      sessionId,
      deviceId,
      localSequence: sequence,
      timestampSemantics: 'operator-entered reference/observed comparison; not independent calibration or spatial ground truth',
    },
  };
}
