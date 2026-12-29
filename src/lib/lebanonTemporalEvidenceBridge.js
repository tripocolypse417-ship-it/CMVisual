/**
 * Read-only projection of canonical WaveRadar event envelopes into the
 * Lebanon digital-twin temporal workspace.
 *
 * This adapter validates the v1 envelope's required structure but does not
 * replace the authoritative JSON Schema validator or verify payload hashes.
 */
export const LEBANON_TWIN_REGION_ID = 'lebanon-mo-us';

const text = value => typeof value === 'string' && value.trim().length > 0;
// Require an explicit RFC 3339 offset. Date.parse alone accepts ambiguous local
// timestamps and date-only strings, which can silently shift event chronology.
const validDate = value => {
  if (!text(value)) return false;
  const match = /^(\\d{4})-(\\d{2})-(\\d{2})T(\\d{2}):(\\d{2}):(\\d{2})(?:\\.\\d{1,9})?(Z|[+-]\\d{2}:\\d{2})$/i.exec(value);
  if (!match) return false;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, zone] = match;
  const year = Number(yearText), month = Number(monthText), day = Number(dayText);
  const hour = Number(hourText), minute = Number(minuteText), second = Number(secondText);
  const calendar = new Date(Date.UTC(year, month - 1, day));
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1
    || calendar.getUTCDate() !== day || hour > 23 || minute > 59 || second > 59) return false;
  if (zone.toUpperCase() !== 'Z') {
    const [, offsetHour, offsetMinute] = /[+-](\\d{2}):(\\d{2})/.exec(zone);
    if (Number(offsetHour) > 23 || Number(offsetMinute) > 59) return false;
  }
  return Number.isFinite(Date.parse(value));
};
const uuid = value => typeof value === 'string'
  && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const clone = value => structuredClone(value);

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
  if (event.schema_version !== '1.0.0') return 'UNSUPPORTED_SCHEMA_VERSION';
  if (!uuid(event.event_id)) return 'EVENT_ID_INVALID';
  if (!EVENT_TYPES.has(event.event_type)) return 'EVENT_TYPE_INVALID';

  const source = event.source;
  if (!source || !text(source.source_id) || !text(source.source_type)
    || !text(source.adapter_id) || !text(source.adapter_version)) return 'SOURCE_INVALID';

  const timing = event.timing;
  if (!timing || !CLOCK_DOMAINS.has(timing.observed_clock_domain)) return 'CLOCK_DOMAIN_INVALID';
  if (timing.observed_at !== null && timing.observed_at !== undefined && !validDate(timing.observed_at)) return 'OBSERVED_AT_INVALID';
  if (timing.observed_clock_domain !== 'UTC_UNIX' && timing.observed_at != null) return 'NON_UTC_OBSERVED_AT_PRESENT';
  if (timing.observed_monotonic_ns != null
    && (!Number.isSafeInteger(timing.observed_monotonic_ns) || timing.observed_monotonic_ns < 0)) return 'MONOTONIC_TIME_INVALID';
  if (!validDate(timing.received_at)) return 'RECEIVED_AT_INVALID';

  const provenance = event.provenance;
  if (!provenance || !EVIDENCE_CLASSES.has(provenance.evidence_class)
    || !INTEGRITY_STATES.has(provenance.integrity_state)
    || !text(provenance.collection_method)) return 'PROVENANCE_INVALID';

  const payload = event.payload;
  if (!payload || !text(payload.payload_schema)
    || !payload.data || typeof payload.data !== 'object' || Array.isArray(payload.data)) return 'PAYLOAD_INVALID';

  const evidence = event.evidence;
  if (!evidence || !('raw_payload_ref' in evidence)
    || !('raw_payload_sha256' in evidence)
    || !text(evidence.retention_class)
    || typeof evidence.redaction_applied !== 'boolean') return 'EVIDENCE_INVALID';
  if (evidence.raw_payload_sha256 != null
    && (typeof evidence.raw_payload_sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(evidence.raw_payload_sha256))) return 'PAYLOAD_DIGEST_INVALID';

  return null;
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

  return {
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
      'This adapter checks required v1 structure but is not a substitute for full JSON Schema validation.',
      'This projection does not establish location, accuracy, occupancy, hazard state, prediction quality, or life-safety readiness.',
    ],
  };
}
