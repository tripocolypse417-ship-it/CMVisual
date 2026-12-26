import { createHash } from 'node:crypto';

const EVIDENCE_CLASSES = new Set(['MEASURED','DERIVED','INFERRED','PREDICTED','SIMULATED','UNKNOWN','UNAVAILABLE','ENVIRONMENTAL','GROUND_TRUTH_OPERATOR_MARKER','FEDERATED_MEASURED','CONFLICT']);
const INTEGRITY_STATES = new Set(['UNASSESSED','CHECKSUMMED','VERIFIED','FAILED','QUARANTINED']);
const EVENT_TYPES = new Set(['OBSERVATION','DEVICE_STATUS','DISCOVERY_CANDIDATE','SCENE_ENTITY_UPSERT','SCENE_ENTITY_DELETE','SCENE_RELATION','PREDICTION','ANNOTATION','VALIDATION_RESULT']);
const RETENTION_CLASSES = new Set(['INCIDENT_EVIDENCE','OPERATIONAL_TELEMETRY','DIAGNOSTIC','RESEARCH','EPHEMERAL']);

function isObject(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function isDateTime(value) { return typeof value === 'string' && Number.isFinite(Date.parse(value)); }
function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (isObject(value)) return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonicalize(value[key])]));
  return value;
}
export function sha256CanonicalJson(value) {
  return createHash('sha256').update(JSON.stringify(canonicalize(value)), 'utf8').digest('hex');
}

/**
 * Local, deterministic gate for the WaveRadar event-envelope mirror.
 * A PASS means envelope integrity checks passed; it does not mean sensor
 * accuracy, spatial validity, operational readiness, or safety certification.
 */
export function evaluateMirrorEvent(event) {
  const errors = [];
  const blockers = [];
  if (!isObject(event)) return { status: 'REJECTED', errors: ['EVENT_NOT_OBJECT'], blockers: [], evidenceClass: 'UNKNOWN', operationalEligible: false };
  if (typeof event.event_id !== 'string' || !event.event_id.trim()) errors.push('EVENT_ID_MISSING');
  if (event.schema_version !== '1.0.0') errors.push('SCHEMA_VERSION_UNSUPPORTED');
  if (!EVENT_TYPES.has(event.event_type)) errors.push('EVENT_TYPE_UNSUPPORTED');
  if (!isObject(event.source) || !['source_id','source_type','adapter_id','adapter_version'].every(k => typeof event.source[k] === 'string' && event.source[k].trim())) errors.push('SOURCE_IDENTITY_INCOMPLETE');
  if (!isObject(event.timing)) errors.push('TIMING_MISSING');
  else {
    if (event.timing.observed_at !== null && !isDateTime(event.timing.observed_at)) errors.push('OBSERVED_AT_INVALID');
    if (!['UTC_UNIX','DEVICE_MONOTONIC','SENSOR_HARDWARE','REMOTE_CLOCK','UNKNOWN'].includes(event.timing.observed_clock_domain)) errors.push('CLOCK_DOMAIN_INVALID');
    if (!isDateTime(event.timing.received_at)) errors.push('RECEIVED_AT_INVALID');
    if (event.timing.observed_at === null) blockers.push('SOURCE_OBSERVATION_TIME_UNAVAILABLE');
    if (event.timing.observed_clock_domain === 'UNKNOWN') blockers.push('SOURCE_CLOCK_DOMAIN_UNKNOWN');
  }
  const provenance = event.provenance;
  if (!isObject(provenance)) errors.push('PROVENANCE_MISSING');
  else {
    if (!EVIDENCE_CLASSES.has(provenance.evidence_class)) errors.push('EVIDENCE_CLASS_INVALID');
    if (!INTEGRITY_STATES.has(provenance.integrity_state)) errors.push('INTEGRITY_STATE_INVALID');
    if (typeof provenance.collection_method !== 'string' || !provenance.collection_method.trim()) errors.push('COLLECTION_METHOD_MISSING');
    if (provenance.evidence_class === 'SIMULATED') blockers.push('SIMULATED_EVIDENCE_TEST_ONLY');
    if (provenance.evidence_class !== 'MEASURED' && provenance.evidence_class !== 'FEDERATED_MEASURED') blockers.push('EVIDENCE_CLASS_NOT_MEASURED');
    if (provenance.integrity_state !== 'VERIFIED') blockers.push('INTEGRITY_NOT_VERIFIED');
  }
  if (!isObject(event.payload) || typeof event.payload.payload_schema !== 'string' || !isObject(event.payload.data)) errors.push('PAYLOAD_INVALID');
  const evidence = event.evidence;
  if (!isObject(evidence)) errors.push('EVIDENCE_METADATA_MISSING');
  else {
    if (!RETENTION_CLASSES.has(evidence.retention_class)) errors.push('RETENTION_CLASS_INVALID');
    if (typeof evidence.redaction_applied !== 'boolean') errors.push('REDACTION_STATE_MISSING');
    if (evidence.raw_payload_sha256 == null) blockers.push('RAW_PAYLOAD_DIGEST_MISSING');
    else if (!/^[a-fA-F0-9]{64}$/.test(evidence.raw_payload_sha256)) errors.push('RAW_PAYLOAD_DIGEST_FORMAT_INVALID');
    else if (isObject(event.payload) && isObject(event.payload.data) && sha256CanonicalJson(event.payload.data) !== evidence.raw_payload_sha256.toLowerCase()) errors.push('RAW_PAYLOAD_DIGEST_MISMATCH');
  }
  const status = errors.length ? 'REJECTED' : blockers.length ? 'BLOCKED' : 'PASS';
  return {
    eventId: event.event_id,
    status,
    errors,
    blockers,
    evidenceClass: provenance?.evidence_class ?? 'UNKNOWN',
    integrityState: provenance?.integrity_state ?? 'UNASSESSED',
    digestVerified: Boolean(evidence?.raw_payload_sha256 && isObject(event.payload) && isObject(event.payload.data) && sha256CanonicalJson(event.payload.data) === String(evidence.raw_payload_sha256).toLowerCase()),
    operationalEligible: false,
    claimsAllowed: ['envelope_structure_checked', ...(status === 'PASS' ? ['payload_digest_matches'] : [])],
    claimsProhibited: ['sensor_accuracy','spatial_accuracy','independent_ground_truth','operational_readiness','life_safety_certification'],
  };
}

export function evaluateMirrorBatch(events) {
  const rows = (Array.isArray(events) ? events : []).map(evaluateMirrorEvent);
  return {
    mirrorVersion: '1.0.0',
    status: rows.some(r => r.status === 'REJECTED') ? 'FAIL' : rows.some(r => r.status === 'BLOCKED') ? 'BLOCKED' : 'PASS',
    total: rows.length,
    pass: rows.filter(r => r.status === 'PASS').length,
    blocked: rows.filter(r => r.status === 'BLOCKED').length,
    rejected: rows.filter(r => r.status === 'REJECTED').length,
    operationalEligible: 0,
    rows,
    statement: 'Mirror results verify only the checks explicitly listed. No result promotes evidence to independent ground truth or authorizes operational use.',
  };
}
