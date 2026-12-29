import { parseTimestamp } from './dataContract.js';

/** Reject stale GNSS fixes rather than reusing old coordinates in new samples. */
export function isFreshGnssFix(fix, now = Date.now(), maxAgeMs = 15000) {
  const timestamp = parseTimestamp(fix?.captured_at);
  return Number.isFinite(timestamp) && Number.isFinite(now)
    && Number.isSafeInteger(maxAgeMs) && maxAgeMs >= 0
    && now >= timestamp && now - timestamp <= maxAgeMs;
}

/** Normalize an opt-in browser GNSS fix without treating it as ground truth. */
export function normalizeGnssFix(position) {
  const coords = position?.coords;
  const timestamp = parseTimestamp(position?.timestamp);
  if (!coords || !Number.isFinite(coords.latitude) || coords.latitude < -90 || coords.latitude > 90
    || !Number.isFinite(coords.longitude) || coords.longitude < -180 || coords.longitude > 180
    || !Number.isFinite(coords.accuracy) || coords.accuracy < 0
    || timestamp === null || !Number.isFinite(new Date(timestamp).getTime())) return null;
  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracy_m: coords.accuracy,
    altitude_m: Number.isFinite(coords.altitude) ? coords.altitude : null,
    altitude_accuracy_m: Number.isFinite(coords.altitudeAccuracy) ? coords.altitudeAccuracy : null,
    heading_deg: Number.isFinite(coords.heading) ? coords.heading : null,
    speed_mps: Number.isFinite(coords.speed) ? coords.speed : null,
    captured_at: new Date(timestamp).toISOString(),
    clock_domain: 'UTC_UNIX',
    source: 'BROWSER_GEOLOCATION',
    evidence_class: 'MEASURED',
    calibration_status: 'UNVERIFIED',
  };
}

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
