/**
 * Read-only projection of canonical WaveRadar event envelopes into the
 * Lebanon digital-twin temporal workspace.
 *
 * This adapter enforces v1 field constraints but does not replace an independent
 * JSON Schema validator or verify payload hashes.
 */
export const LEBANON_TWIN_REGION_ID = 'lebanon-mo-us';

const text = value => typeof value === 'string' && value.trim().length > 0;
function isJsonSafe(value, seen = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object' || seen.has(value)) return false;
  if (Object.getOwnPropertySymbols(value).length) return false;
  const isArray = Array.isArray(value);
  const prototype = Object.getPrototypeOf(value);
  if (!isArray && prototype !== Object.prototype && prototype !== null) return false;
  seen.add(value);
  const valid = isArray
    ? value.every(item => item !== undefined && isJsonSafe(item, seen))
    : Object.keys(value).every(key => value[key] !== undefined && isJsonSafe(value[key], seen));
  seen.delete(value);
  return valid;
}
const onlyKeys = (value, allowed) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).every(key => allowed.includes(key));
const RETENTION_CLASSES = new Set([
  'INCIDENT_EVIDENCE', 'OPERATIONAL_TELEMETRY', 'DIAGNOSTIC', 'RESEARCH', 'EPHEMERAL', 'UNKNOWN',
]);
// Require an explicit RFC 3339 offset. Date.parse alone accepts ambiguous local
// timestamps and date-only strings, which can silently shift event chronology.
const validDate = value => {
  if (!text(value)) return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:\d{2})$/i.exec(value);
  if (!match) return false;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, zone] = match;
  const year = Number(yearText), month = Number(monthText), day = Number(dayText);
  const hour = Number(hourText), minute = Number(minuteText), second = Number(secondText);
  const calendar = new Date(Date.UTC(year, month - 1, day));
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1
    || calendar.getUTCDate() !== day || hour > 23 || minute > 59 || second > 59) return false;
  if (zone.toUpperCase() !== 'Z') {
    const [, offsetHour, offsetMinute] = /[+-](\d{2}):(\d{2})/.exec(zone);
    if (Number(offsetHour) > 23 || Number(offsetMinute) > 59) return false;
  }
  return Number.isFinite(Date.parse(value));
};
const uuid = value => typeof value === 'string'
  && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const clone = value => structuredClone(value);

// Freeze the detached projection recursively so downstream views cannot mutate
// evidence envelopes or their nested payloads after composition.
const deepFreeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
};

const EVENT_TYPES = new Set([
  'OBSERVATION', 'DEVICE_STATUS', 'DISCOVERY_CANDIDATE', 'SCENE_ENTITY_UPSERT',
  'SCENE_ENTITY_DELETE', 'SCENE_RELATION', 'PREDICTION', 'ANNOTATION', 'VALIDATION_RESULT',
]);
const EVIDENCE_CLASSES = new Set([
  'MEASURED', 'DERIVED', 'INFERRED', 'PREDICTED', 'SIMULATED', 'UNKNOWN',
  'UNAVAILABLE', 'ENVIRONMENTAL', 'GROUND_TRUTH_OPERATOR_MARKER',
  'FEDERATED_MEASURED', 'CONFLICT',
]);
const INTEGRITY_STATES = new Set(['UNASSESSED', 'CHECKSUMMED', 'VERIFIED', 'FAILED', 'QUARANTINED']);
const CLOCK_DOMAINS = new Set(['UTC_UNIX', 'DEVICE_MONOTONIC', 'SENSOR_HARDWARE', 'REMOTE_CLOCK', 'UNKNOWN']);

function classifyScope(envelope) {
  const declaredRegion = envelope?.payload?.data?.twin_region_id;
  if (declaredRegion === LEBANON_TWIN_REGION_ID) return 'LEBANON_DECLARED';
  if (text(declaredRegion)) return 'OTHER_REGION';
  return 'UNASSIGNED';
}

function validateEnvelopeShape(event) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return 'EVENT_NOT_OBJECT';
  if (!isJsonSafe(event)) return 'EVENT_NOT_JSON_SAFE';
  if (!onlyKeys(event, ['event_id', 'schema_version', 'event_type', 'incident_id', 'session_id', 'source', 'timing', 'provenance', 'spatial', 'payload', 'evidence', 'quality'])) return 'EVENT_PROPERTIES_INVALID';
  if (event.schema_version !== '1.0.0') return 'UNSUPPORTED_SCHEMA_VERSION';
  if (event.incident_id !== undefined && event.incident_id !== null && typeof event.incident_id !== 'string') return 'INCIDENT_ID_INVALID';
  if (event.session_id !== undefined && event.session_id !== null && typeof event.session_id !== 'string') return 'SESSION_ID_INVALID';
  if (!uuid(event.event_id)) return 'EVENT_ID_INVALID';
  if (!EVENT_TYPES.has(event.event_type)) return 'EVENT_TYPE_INVALID';

  const source = event.source;
  if (!onlyKeys(source, ['source_id', 'device_id', 'source_type', 'adapter_id', 'adapter_version', 'capability_id', 'authorization_scope_id'])) return 'SOURCE_PROPERTIES_INVALID';
  if (!source || !text(source.source_id) || !text(source.source_type)
    || !text(source.adapter_id) || !text(source.adapter_version)) return 'SOURCE_INVALID';

  const timing = event.timing;
  if (!onlyKeys(timing, ['observed_at', 'observed_monotonic_ns', 'observed_clock_domain', 'received_at', 'clock_uncertainty_ms', 'measurement_age_ms'])) return 'TIMING_PROPERTIES_INVALID';
  if (!timing || !Object.prototype.hasOwnProperty.call(timing, 'observed_at')) return 'OBSERVED_AT_REQUIRED';
  if (!timing || !CLOCK_DOMAINS.has(timing.observed_clock_domain)) return 'CLOCK_DOMAIN_INVALID';
  if (timing.observed_at !== null && !validDate(timing.observed_at)) return 'OBSERVED_AT_INVALID';
  if (timing.observed_monotonic_ns != null
    && (!Number.isSafeInteger(timing.observed_monotonic_ns) || timing.observed_monotonic_ns < 0)) return 'MONOTONIC_TIME_INVALID';
  if (!validDate(timing.received_at)) return 'RECEIVED_AT_INVALID';

  const provenance = event.provenance;
  if (!onlyKeys(provenance, ['evidence_class', 'integrity_state', 'collection_method', 'parent_event_ids', 'validation_reference_ids', 'limitations'])) return 'PROVENANCE_PROPERTIES_INVALID';
  if (!provenance || !EVIDENCE_CLASSES.has(provenance.evidence_class)
    || !INTEGRITY_STATES.has(provenance.integrity_state)
    || !text(provenance.collection_method)) return 'PROVENANCE_INVALID';

  const payload = event.payload;
  if (!onlyKeys(payload, ['payload_schema', 'data'])) return 'PAYLOAD_PROPERTIES_INVALID';
  if (!payload || !text(payload.payload_schema)
    || !payload.data || typeof payload.data !== 'object' || Array.isArray(payload.data)) return 'PAYLOAD_INVALID';

  const evidence = event.evidence;
  if (!onlyKeys(evidence, ['raw_payload_ref', 'raw_payload_sha256', 'content_type', 'byte_length', 'retention_class', 'redaction_applied'])) return 'EVIDENCE_PROPERTIES_INVALID';
  if (!evidence || !('raw_payload_ref' in evidence)
    || !('raw_payload_sha256' in evidence)
    || !RETENTION_CLASSES.has(evidence.retention_class)
    || typeof evidence.redaction_applied !== 'boolean') return 'EVIDENCE_INVALID';
  if (evidence.raw_payload_sha256 !== null
    && (typeof evidence.raw_payload_sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(evidence.raw_payload_sha256))) return 'PAYLOAD_DIGEST_INVALID';

  if (evidence.byte_length != null && (!Number.isSafeInteger(evidence.byte_length) || evidence.byte_length < 0)) return 'BYTE_LENGTH_INVALID';
  if (event.spatial != null) {
    const spatial = event.spatial;
    if (!onlyKeys(spatial, ['frame_id', 'position', 'orientation_quaternion', 'uncertainty_m', 'pose_status'])) return 'SPATIAL_PROPERTIES_INVALID';
    if (spatial.pose_status != null && !['AVAILABLE', 'PARTIAL', 'UNAVAILABLE', 'UNKNOWN'].includes(spatial.pose_status)) return 'SPATIAL_STATUS_INVALID';
    if (spatial.uncertainty_m != null && (!Number.isFinite(spatial.uncertainty_m) || spatial.uncertainty_m < 0)) return 'SPATIAL_UNCERTAINTY_INVALID';
    if (spatial.position != null && (!onlyKeys(spatial.position, ['x', 'y', 'z', 'unit'])
      || !['m', 'cm', 'mm'].includes(spatial.position.unit)
      || !['x', 'y', 'z'].every(key => typeof spatial.position[key] === 'number'))) return 'SPATIAL_POSITION_INVALID';
    if (spatial.orientation_quaternion != null && (!onlyKeys(spatial.orientation_quaternion, ['x', 'y', 'z', 'w'])
      || !['x', 'y', 'z', 'w'].every(key => typeof spatial.orientation_quaternion[key] === 'number'))) return 'SPATIAL_ORIENTATION_INVALID';
  }
  // Validate every optional field defined by schemas/waveradar-event-envelope-v1.schema.json.
  // Unknown keys are rejected above; these checks close the prior optional-field gaps.
  const stringOrNull = value => value === null || typeof value === 'string';
  const numberOrNull = value => value === null || (typeof value === 'number' && Number.isFinite(value));
  const uniqueStrings = value => Array.isArray(value)
    && value.every(item => typeof item === 'string')
    && new Set(value).size === value.length;
  const uniqueUuids = value => Array.isArray(value)
    && value.every(uuid) && new Set(value).size === value.length;

  if (event.incident_id !== undefined && !stringOrNull(event.incident_id)) return 'INCIDENT_ID_INVALID';
  for (const key of ['device_id', 'capability_id', 'authorization_scope_id']) {
    if (source[key] !== undefined && !stringOrNull(source[key])) return 'SOURCE_OPTIONAL_FIELD_INVALID';
  }
  for (const key of ['clock_uncertainty_ms', 'measurement_age_ms']) {
    if (timing[key] !== undefined && (!numberOrNull(timing[key]) || (timing[key] !== null && timing[key] < 0))) return 'TIMING_OPTIONAL_FIELD_INVALID';
  }
  if (provenance.parent_event_ids !== undefined && !uniqueUuids(provenance.parent_event_ids)) return 'PARENT_EVENT_IDS_INVALID';
  if (provenance.validation_reference_ids !== undefined && !uniqueStrings(provenance.validation_reference_ids)) return 'VALIDATION_REFERENCE_IDS_INVALID';
  if (provenance.limitations !== undefined && (!Array.isArray(provenance.limitations)
    || !provenance.limitations.every(item => typeof item === 'string'))) return 'PROVENANCE_LIMITATIONS_INVALID';

  if (event.spatial != null) {
    const spatial = event.spatial;
    if (spatial.frame_id !== undefined && !stringOrNull(spatial.frame_id)) return 'SPATIAL_FRAME_ID_INVALID';
    if (spatial.position != null && !['x', 'y', 'z'].every(key => Number.isFinite(spatial.position[key]))) return 'SPATIAL_POSITION_INVALID';
    if (spatial.orientation_quaternion != null && !['x', 'y', 'z', 'w'].every(key => Number.isFinite(spatial.orientation_quaternion[key]))) return 'SPATIAL_ORIENTATION_INVALID';
  }

  if (evidence.raw_payload_ref !== null && typeof evidence.raw_payload_ref !== 'string') return 'RAW_PAYLOAD_REF_INVALID';
  if (evidence.content_type !== undefined && !stringOrNull(evidence.content_type)) return 'CONTENT_TYPE_INVALID';
  if (evidence.byte_length !== undefined && evidence.byte_length !== null
    && (!Number.isSafeInteger(evidence.byte_length) || evidence.byte_length < 0)) return 'BYTE_LENGTH_INVALID';

  if (event.quality != null) {
    const quality = event.quality;
    if (!onlyKeys(quality, ['status', 'reason_codes', 'unit', 'calibration_reference', 'sampling_interval_ms'])) return 'QUALITY_PROPERTIES_INVALID';
    if (quality.status !== undefined && !['NOT_ASSESSED', 'ACCEPTED', 'WARNING', 'REJECTED', 'QUARANTINED'].includes(quality.status)) return 'QUALITY_STATUS_INVALID';
    if (quality.reason_codes !== undefined && !uniqueStrings(quality.reason_codes)) return 'QUALITY_REASON_CODES_INVALID';
    for (const key of ['unit', 'calibration_reference']) {
      if (quality[key] !== undefined && !stringOrNull(quality[key])) return 'QUALITY_OPTIONAL_FIELD_INVALID';
    }
    if (quality.sampling_interval_ms !== undefined
      && (!numberOrNull(quality.sampling_interval_ms) || (quality.sampling_interval_ms !== null && quality.sampling_interval_ms < 0))) return 'QUALITY_SAMPLING_INTERVAL_INVALID';
  }
  return null;
}

/**
 * Read-only projection from the encrypted SQLite evidence-ledger model.
 * Only an explicit twin_region_id declaration assigns an event to Lebanon.
 * UTC timeline positions are emitted only for declared UTC clock domains;
 * device/remote/unknown clocks remain unaligned.
 */
export function buildLebanonEvidenceLedgerProjection(ledger) {
  if (!ledger || !Array.isArray(ledger.events) || !Array.isArray(ledger.rejected)) {
    throw new TypeError('VALID_EVIDENCE_LEDGER_REQUIRED');
  }
  const utcDomains = new Set(['UTC', 'UTC_UNIX', 'UNIX_EPOCH_MILLISECONDS']);
  const events = ledger.events.map((event) => {
    const declaredRegion = event.payload?.twin_region_id ?? event.payload?.data?.twin_region_id;
    const regionScope = declaredRegion === LEBANON_TWIN_REGION_ID
      ? 'LEBANON_DECLARED'
      : typeof declaredRegion === 'string' && declaredRegion.trim()
        ? 'OTHER_REGION' : 'UNASSIGNED';
    const hasUtcCapture = event.capturedAt != null && utcDomains.has(event.clockDomain);
    const observedAt = hasUtcCapture && Number.isFinite(new Date(event.capturedAt).getTime())
      ? new Date(event.capturedAt).toISOString() : null;
    const receivedAt = event.receivedAt != null && Number.isFinite(new Date(event.receivedAt).getTime())
      ? new Date(event.receivedAt).toISOString() : null;
    const gnss = event.payload?.location;
    const gnssTimestamp = typeof gnss?.captured_at === 'string' ? Date.parse(gnss.captured_at) : NaN;
    const eventCaptureMs = Number.isFinite(event.capturedAt) ? event.capturedAt : NaN;
    const eventReceiptMs = Number.isFinite(event.receivedAt) ? event.receivedAt : NaN;
    const gnssAlignedToCapture = Number.isFinite(eventCaptureMs)
      && Number.isFinite(eventReceiptMs)
      && ['UTC', 'UTC_UNIX', 'UNIX_EPOCH_MILLISECONDS'].includes(event.clockDomain)
      && Math.abs(eventCaptureMs - gnssTimestamp) <= 15000
      && gnssTimestamp <= eventReceiptMs + 1000;
    const spatial = gnssAlignedToCapture
      && event.coordinateFrame === 'WGS84'
      && gnss?.source === 'BROWSER_GEOLOCATION'
      && gnss?.clock_domain === 'UTC_UNIX'
      && gnss?.evidence_class === 'MEASURED'
      && gnss?.calibration_status === 'UNVERIFIED'
      && Number.isFinite(gnss.latitude) && gnss.latitude >= -90 && gnss.latitude <= 90
      && Number.isFinite(gnss.longitude) && gnss.longitude >= -180 && gnss.longitude <= 180
      && Number.isFinite(gnss.accuracy_m) && gnss.accuracy_m >= 0
      && validDate(gnss.captured_at)
      && Number.isFinite(gnssTimestamp)
      ? {
          latitude: gnss.latitude,
          longitude: gnss.longitude,
          uncertainty_m: gnss.accuracy_m,
          coordinate_reference_system: 'EPSG:4326',
          observed_at: new Date(gnssTimestamp).toISOString(),
          source: 'BROWSER_GEOLOCATION',
          evidence_class: 'MEASURED',
          calibration_status: 'UNVERIFIED',
        }
      : null;
    const reference = event.payload?.referenceCoordinates;
    const referenceAccuracy = reference?.accuracyMeters;
    const controlPoint = Boolean(spatial)
      && event.coordinateFrame === 'WGS84'
      && event.payload?.comparisonMethod === 'HAVERSINE_WGS84_HORIZONTAL_RESIDUAL'
      && text(event.payload?.referenceSource)
      && Number.isFinite(reference?.latitude) && reference.latitude >= -90 && reference.latitude <= 90
      && Number.isFinite(reference?.longitude) && reference.longitude >= -180 && reference.longitude <= 180
      && (referenceAccuracy == null || (Number.isFinite(referenceAccuracy) && referenceAccuracy >= 0))
      ? {
          latitude: reference.latitude,
          longitude: reference.longitude,
          uncertainty_m: referenceAccuracy ?? null,
          coordinate_reference_system: 'EPSG:4326',
          source: event.payload.referenceSource,
          verification_status: 'OPERATOR_SUPPLIED_UNVERIFIED',
          horizontal_error_m: Number.isFinite(event.payload.horizontalErrorMeters)
            ? event.payload.horizontalErrorMeters : null,
          combined_uncertainty_m: Number.isFinite(event.payload.combinedUncertaintyMeters)
            ? event.payload.combinedUncertaintyMeters : null,
        }
      : null;
    return {
      event_id: event.eventId,
      event_type: event.eventType,
      event_kind: event.payload?.event_kind ?? null,
      incident_id: event.incidentId,
      source_id: event.sourceId ?? null,
      sequence: event.sequence ?? null,
      region_scope: regionScope,
      region_assignment_method: event.payload?.region_assignment_method ?? null,
      spatial,
      control_point: controlPoint,
      observed_at: observedAt,
      received_at: receivedAt,
      clock_domain: event.clockDomain || 'UNKNOWN',
      timeline_at: observedAt,
      evidence_class: event.evidenceClass || 'UNKNOWN',
      integrity_state: event.integrityState || 'UNASSESSED',
      source_event_ids: Array.isArray(event.sourceEventIds) ? [...event.sourceEventIds] : [],
      payload: event.payload,
    };
  });
  const lebanonEvents = events.filter(event => event.region_scope === 'LEBANON_DECLARED');
  const unassignedEvents = events.filter(event => event.region_scope === 'UNASSIGNED');
  return deepFreeze({
    status: 'READ_ONLY_LEDGER_PROJECTION',
    region_id: LEBANON_TWIN_REGION_ID,
    projection_type: 'READ_ONLY_TEMPORAL_EVIDENCE',
    quality_status: 'NOT_ASSESSED',
    operational_eligibility: false,
    event_count: events.length,
    lebanon_declared_event_count: lebanonEvents.length,
    unassigned_event_count: unassignedEvents.length,
    rejected_count: ledger.rejected.length,
    events,
    rejected: ledger.rejected,
    limitations: [
      'Only an explicit twin_region_id declaration assigns an event to Lebanon.',
      'Only declared UTC clock domains receive timeline positions; other clocks remain unaligned.',
      'The SQLite ledger preserves source evidence but this projection does not independently verify physical accuracy or source truth.',
      'Opt-in GNSS fixes are device-reported with uncertainty and unverified calibration; mapping requires explicit Lebanon declaration and a point inside the loaded city boundary.',
      'No spatial position, building identity, occupancy, hazard, or prediction is inferred from a sensor event.',
      'Operational eligibility remains false.',
    ],
  });
}

/**
 * @param {Array<object>} envelopes Canonical v1 envelopes, unmodified.
 * @returns {object} Deterministic, read-only temporal projection.
 */
export function buildLebanonTemporalEvidenceProjection(envelopes = []) {
  if (!Array.isArray(envelopes)) throw new TypeError('EVENTS_MUST_BE_ARRAY');

  const seen = new Set();
  const rejected = [];
  const projected = [];

  for (const event of envelopes) {
    const reason = validateEnvelopeShape(event);
    if (reason) {
      rejected.push({ event_id: event?.event_id ?? null, reason });
      continue;
    }
    if (seen.has(event.event_id)) {
      rejected.push({ event_id: event.event_id, reason: 'DUPLICATE_EVENT_ID' });
      continue;
    }
    seen.add(event.event_id);

    const utcObservedAt = event.timing.observed_clock_domain === 'UTC_UNIX'
      && validDate(event.timing.observed_at)
      ? new Date(event.timing.observed_at).toISOString()
      : null;

    projected.push({
      event_id: event.event_id,
      event_type: event.event_type,
      region_scope: classifyScope(event),
      observed_at: event.timing.observed_at ?? null,
      observed_monotonic_ns: event.timing.observed_monotonic_ns ?? null,
      observed_clock_domain: event.timing.observed_clock_domain,
      timeline_at: utcObservedAt,
      received_at: new Date(event.timing.received_at).toISOString(),
      source_id: event.source.source_id,
      evidence_class: event.provenance.evidence_class,
      integrity_state: event.provenance.integrity_state,
      spatial_status: event.spatial?.pose_status || 'UNAVAILABLE',
      spatial_frame_id: event.spatial?.frame_id || null,
      parent_event_ids: Array.isArray(event.provenance.parent_event_ids)
        ? [...event.provenance.parent_event_ids] : [],
      envelope: clone(event),
    });
  }

  // Receipt order is transport order, not event-time order.
  projected.sort((a, b) => a.received_at.localeCompare(b.received_at)
    || a.event_id.localeCompare(b.event_id));

  const lebanonEvents = projected.filter(item => item.region_scope === 'LEBANON_DECLARED');
  const unassignedEvents = projected.filter(item => item.region_scope === 'UNASSIGNED');

  return deepFreeze({
    schema_version: '1.0.0',
    region_id: LEBANON_TWIN_REGION_ID,
    projection_type: 'READ_ONLY_TEMPORAL_EVIDENCE',
    quality_status: 'NOT_ASSESSED',
    operational_eligibility: false,
    event_count: projected.length,
    lebanon_declared_event_count: lebanonEvents.length,
    unassigned_event_count: unassignedEvents.length,
    events: projected,
    rejected,
    limitations: [
      'Events are not assigned to Lebanon unless their payload explicitly declares twin_region_id.',
      'Non-UTC source clocks are retained verbatim and are not converted into UTC timeline positions.',
      'Device receipt time is not a substitute for source observation time.',
      'Spatial pose, frame, and uncertainty are displayed only when supplied by the source envelope.',
      'Envelope integrity labels are preserved, not independently verified by this projection.',
      'This adapter enforces the v1 schema contract in code; the JSON Schema document remains the published interoperability artifact and should be checked independently in CI.',
      'This projection does not establish location, accuracy, occupancy, hazard state, prediction quality, or life-safety readiness.',
    ],
  });
}
