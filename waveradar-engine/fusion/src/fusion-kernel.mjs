import { canonicalJson } from '../../src/engine.mjs';

const SHA256 = /^[a-f0-9]{64}$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RFC3339 = /^(\\d{4})-(\\d{2})-(\\d{2})T(\\d{2}):(\\d{2}):(\\d{2})(?:\\.\\d{1,9})?(Z|([+-])(\\d{2}):(\\d{2}))$/;
const ALLOWED_EVIDENCE = new Set(['MEASURED']);

function timeMs(value) {
  if (typeof value !== 'string') return null;
  const match = RFC3339.exec(value);
  if (!match) return null;
  const [, ys, mos, ds, hs, mis, ss, zone, , oh, om] = match;
  const [y, mo, d, h, mi, sec] = [ys, mos, ds, hs, mis, ss].map(Number);
  if (mo < 1 || mo > 12 || h > 23 || mi > 59 || sec > 59
    || (zone !== 'Z' && (Number(oh) > 23 || Number(om) > 59))) return null;
  const date = new Date(Date.UTC(y, mo - 1, d, h, mi, sec));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}
function stableKey(value) { return canonicalJson(value); }
function reason(code, detail = null) { return detail ? { code, detail } : { code }; }

/**
 * Deterministic, evidence-gated event fusion.
 *
 * This function does not estimate truth, average measurements, infer spatial
 * relationships, or calculate confidence. It groups exact, typed assertions
 * and reports source diversity, conflicts, and rejected inputs.
 */
export function fuseIncidentEvents(events, options = {}) {
  const nowMs = typeof options.now === 'number' ? options.now : timeMs(options.now);
  const maxAgeMs = Number.isFinite(options.maxAgeMs) ? options.maxAgeMs : 60_000;
  const maxClockUncertaintyMs = Number.isFinite(options.maxClockUncertaintyMs)
    ? options.maxClockUncertaintyMs : 1_000;
  const maxFutureSkewMs = Number.isFinite(options.maxFutureSkewMs)
    ? options.maxFutureSkewMs : 1_000;

  if (!Array.isArray(events)) throw new TypeError('EVENTS_MUST_BE_ARRAY');
  if (!Number.isFinite(nowMs)) throw new TypeError('VALID_NOW_REQUIRED');
  if (maxAgeMs < 0 || maxClockUncertaintyMs < 0 || maxFutureSkewMs < 0) {
    throw new RangeError('FUSION_THRESHOLDS_MUST_BE_NON_NEGATIVE');
  }

  const rejected = [];
  const accepted = [];
  const eventIdCounts = new Map();
  const digestCounts = new Map();
  for (const event of events) {
    if (typeof event?.event_id === 'string') eventIdCounts.set(event.event_id, (eventIdCounts.get(event.event_id) ?? 0) + 1);
    const digest = event?.evidence?.raw_payload_sha256;
    if (typeof digest === 'string' && SHA256.test(digest)) {
      const key = digest.toLowerCase();
      digestCounts.set(key, (digestCounts.get(key) ?? 0) + 1);
    }
  }

  for (const event of events) {
    const reasons = [];
    const eventId = event?.event_id ?? null;
    if (!event || typeof event !== 'object' || Array.isArray(event)) {
      rejected.push({ event_id: null, reasons: [reason('EVENT_NOT_OBJECT')] });
      continue;
    }
    if (typeof eventId !== 'string' || !UUID.test(eventId)) reasons.push(reason('EVENT_ID_INVALID_OR_MISSING'));
    else if (eventIdCounts.get(eventId) > 1) reasons.push(reason('DUPLICATE_EVENT_ID'));

    if (event.event_type !== 'OBSERVATION') reasons.push(reason('OBSERVATION_EVENT_REQUIRED'));
    if (typeof event.incident_id !== 'string' || !event.incident_id.trim()) reasons.push(reason('INCIDENT_ID_REQUIRED'));

    const source = event.source ?? {};
    if (typeof source.source_id !== 'string' || !source.source_id.trim()) reasons.push(reason('SOURCE_ID_REQUIRED'));
    const sourceIdentity = typeof source.device_id === 'string' && source.device_id.trim()
      ? 'device:' + source.device_id.trim()
      : typeof source.source_id === 'string' && source.source_id.trim()
        ? 'source:' + source.source_id.trim() : null;
    if (!sourceIdentity) reasons.push(reason('SOURCE_IDENTITY_UNAVAILABLE'));

    const timing = event.timing ?? {};
    const observedAt = timeMs(timing.observed_at);
    const receivedAt = timeMs(timing.received_at);
    if (observedAt === null) reasons.push(reason('VALID_OBSERVED_AT_REQUIRED'));
    if (receivedAt === null) reasons.push(reason('VALID_RECEIVED_AT_REQUIRED'));
    if (timing.observed_clock_domain !== 'UTC_UNIX') reasons.push(reason('UNRECONCILED_CLOCK_DOMAIN'));
    if (!Number.isFinite(timing.clock_uncertainty_ms)
      || timing.clock_uncertainty_ms < 0
      || timing.clock_uncertainty_ms > maxClockUncertaintyMs) {
      reasons.push(reason('CLOCK_UNCERTAINTY_OUT_OF_POLICY'));
    }
    if (observedAt !== null) {
      const age = nowMs - observedAt;
      if (age > maxAgeMs) reasons.push(reason('OBSERVATION_STALE'));
      if (age < -maxFutureSkewMs) reasons.push(reason('OBSERVATION_FROM_FUTURE'));
    }
    if (observedAt !== null && receivedAt !== null && observedAt > receivedAt + maxFutureSkewMs) {
      reasons.push(reason('OBSERVATION_AFTER_RECEIPT'));
    }

    const provenance = event.provenance ?? {};
    if (!ALLOWED_EVIDENCE.has(provenance.evidence_class)) {
      reasons.push(reason('EVIDENCE_CLASS_NOT_ELIGIBLE', provenance.evidence_class ?? 'MISSING'));
    }
    if (provenance.integrity_state !== 'VERIFIED') reasons.push(reason('INTEGRITY_NOT_VERIFIED'));
    const quality = event.quality?.status;
    if (quality === 'REJECTED' || quality === 'QUARANTINED') reasons.push(reason('QUALITY_REJECTED_OR_QUARANTINED'));
    if (typeof provenance.collection_method !== 'string' || !provenance.collection_method.trim()) {
      reasons.push(reason('COLLECTION_METHOD_REQUIRED'));
    }

    const evidence = event.evidence ?? {};
    const digest = evidence.raw_payload_sha256;
    if (typeof evidence.raw_payload_ref !== 'string' || !evidence.raw_payload_ref.trim()) {
      reasons.push(reason('RAW_PAYLOAD_REFERENCE_REQUIRED'));
    }
    if (typeof digest !== 'string' || !SHA256.test(digest)) {
      reasons.push(reason('RAW_PAYLOAD_SHA256_REQUIRED'));
    } else if (digestCounts.get(digest.toLowerCase()) > 1) {
      reasons.push(reason('DUPLICATE_RAW_PAYLOAD_DIGEST'));
    }

    const assertion = event.payload?.data?.assertion;
    if (!assertion || typeof assertion !== 'object' || Array.isArray(assertion)
      || typeof assertion.subject_id !== 'string' || !assertion.subject_id.trim()
      || typeof assertion.predicate !== 'string' || !assertion.predicate.trim()
      || !Object.prototype.hasOwnProperty.call(assertion, 'value')) {
      reasons.push(reason('TYPED_ASSERTION_REQUIRED'));
    }

    if (reasons.length) {
      rejected.push({ event_id: eventId, reasons });
      continue;
    }

    accepted.push({
      event_id: eventId,
      incident_id: event.incident_id,
      source_identity: sourceIdentity,
      source_id: source.source_id,
      observed_at: timing.observed_at,
      assertion: {
        subject_id: assertion.subject_id,
        predicate: assertion.predicate,
        value: assertion.value
      }
    });
  }

  const groups = new Map();
  for (const item of accepted) {
    const key = stableKey([item.incident_id, item.assertion.subject_id, item.assertion.predicate]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }

  const results = [...groups.entries()].map(([key, items]) => {
    const values = new Map();
    for (const item of items) {
      const valueKey = stableKey(item.assertion.value);
      if (!values.has(valueKey)) values.set(valueKey, []);
      values.get(valueKey).push(item);
    }
    const distinctSources = new Set(items.map(item => item.source_identity));
    const conflict = values.size > 1;
    const onlyValue = values.size === 1 ? [...values.values()][0] : null;
    const uniqueValueSources = onlyValue
      ? new Set(onlyValue.map(item => item.source_identity)).size : 0;
    const [incidentId, subjectId, predicate] = JSON.parse(key);
    return {
      incident_id: incidentId,
      subject_id: subjectId,
      predicate,
      status: conflict ? 'CONFLICTED'
        : uniqueValueSources >= 2 ? 'MULTI_SOURCE_SUPPORT'
          : 'SINGLE_SOURCE_ONLY',
      value: conflict ? null : onlyValue[0].assertion.value,
      event_ids: items.map(item => item.event_id).sort(),
      distinct_source_identities: distinctSources.size,
      distinct_source_identities_supporting_value: uniqueValueSources,
      source_independence: 'NOT_ESTABLISHED_BY_IDENTITY_DIFFERENCE',
      conflict_values: conflict ? [...values.entries()].map(([value, rows]) => ({
        value: JSON.parse(value),
        event_ids: rows.map(row => row.event_id).sort(),
        source_identities: [...new Set(rows.map(row => row.source_identity))].sort()
      })) : [],
      confidence: null,
      operational_eligibility: false
    };
  }).sort((a, b) => stableKey([a.incident_id, a.subject_id, a.predicate])
    .localeCompare(stableKey([b.incident_id, b.subject_id, b.predicate])));

  return {
    status: accepted.length ? 'EVALUATED' : 'BLOCKED',
    policy: {
      eligible_evidence_classes: ['MEASURED'],
      required_integrity_state: 'VERIFIED',
      required_clock_domain: 'UTC_UNIX',
      max_age_ms: maxAgeMs,
      max_clock_uncertainty_ms: maxClockUncertaintyMs,
      no_averaging: true,
      no_confidence_inflation: true
    },
    input_count: events.length,
    accepted_count: accepted.length,
    rejected_count: rejected.length,
    accepted_event_ids: accepted.map(item => item.event_id).sort(),
    rejected,
    results,
    limitations: [
      'Distinct source identities do not prove statistically or physically independent sources.',
      'A multi-source match is not proof that an assertion is true.',
      'This kernel does not perform sensor calibration, coordinate transforms, probabilistic fusion, prediction, or operational authorization.',
      'Only exact typed assertions are grouped; no numeric measurements are averaged.'
    ],
    operational_eligible: false
  };
}
