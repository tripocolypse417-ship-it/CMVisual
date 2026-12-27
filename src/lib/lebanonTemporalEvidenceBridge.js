/**
 * Read-only projection of canonical WaveRadar event envelopes into the
 * Lebanon digital-twin temporal workspace.
 *
 * This adapter never assigns geography, converts non-UTC clocks, edits source
 * envelopes, or promotes evidence integrity/validation status.
 */
export const LEBANON_TWIN_REGION_ID = 'lebanon-mo-us';

const text = value => typeof value === 'string' && value.trim().length > 0;
const validDate = value => text(value) && Number.isFinite(Date.parse(value));
const clone = value => structuredClone(value);

function classifyScope(envelope) {
  const declaredRegion = envelope?.payload?.data?.twin_region_id;
  if (declaredRegion === LEBANON_TWIN_REGION_ID) return 'LEBANON_DECLARED';
  if (text(declaredRegion)) return 'OTHER_REGION';
  return 'UNASSIGNED';
}

function validateEnvelopeShape(event) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return 'EVENT_NOT_OBJECT';
  if (event.schema_version !== '1.0.0') return 'UNSUPPORTED_SCHEMA_VERSION';
  if (!text(event.event_id)) return 'EVENT_ID_MISSING';
  if (!text(event.event_type)) return 'EVENT_TYPE_MISSING';
  if (!text(event.source?.source_id)) return 'SOURCE_ID_MISSING';
  if (!text(event.timing?.observed_clock_domain)) return 'CLOCK_DOMAIN_MISSING';
  if (!validDate(event.timing?.received_at)) return 'RECEIVED_AT_INVALID';
  if (!text(event.provenance?.evidence_class)) return 'EVIDENCE_CLASS_MISSING';
  if (!text(event.provenance?.integrity_state)) return 'INTEGRITY_STATE_MISSING';
  if (!event.payload || typeof event.payload.data !== 'object' || event.payload.data === null) return 'PAYLOAD_MISSING';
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

  // Arrival order is safe to compare across devices. Source-observation order
  // is exposed separately and only when the source clock is explicitly UTC.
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
      'This projection does not establish location, accuracy, occupancy, hazard state, prediction quality, or life-safety readiness.',
    ],
  };
}
