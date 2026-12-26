import { createHash } from 'node:crypto';

const EVIDENCE_CLASSES = new Set(['MEASURED','DERIVED','INFERRED','PREDICTED','SIMULATED','UNKNOWN','UNAVAILABLE','ENVIRONMENTAL','GROUND_TRUTH_OPERATOR_MARKER','FEDERATED_MEASURED','CONFLICT']);
const INTEGRITY_STATES = new Set(['UNASSESSED','CHECKSUMMED','VERIFIED','FAILED','QUARANTINED']);
const EVENT_TYPES = new Set(['OBSERVATION','DEVICE_STATUS','DISCOVERY_CANDIDATE','SCENE_ENTITY_UPSERT','SCENE_ENTITY_DELETE','SCENE_RELATION','PREDICTION','ANNOTATION','VALIDATION_RESULT']);
const RETENTION_CLASSES = new Set(['INCIDENT_EVIDENCE','OPERATIONAL_TELEMETRY','DIAGNOSTIC','RESEARCH','EPHEMERAL']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const canonicalize = value => Array.isArray(value) ? value.map(canonicalize) : isObject(value) ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonicalize(value[key])])) : value;

export function sha256CanonicalJson(value) {
  return createHash('sha256').update(JSON.stringify(canonicalize(value)), 'utf8').digest('hex');
}

function checkType(value, type) {
  if (Array.isArray(type)) return type.some(t => checkType(value, t));
  if (type === 'object') return isObject(value);
  if (type === 'array') return Array.isArray(value);
  if (type === 'null') return value === null;
  if (type === 'integer') return Number.isInteger(value);
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
  if (type === 'string') return typeof value === 'string';
  if (type === 'boolean') return typeof value === 'boolean';
  return true;
}

function validateSchemaNode(value, schema, path, errors) {
  if (schema.const !== undefined && value !== schema.const) errors.push({ code: 'CONST_MISMATCH', path });
  if (schema.enum && !schema.enum.includes(value)) errors.push({ code: 'ENUM_MISMATCH', path });
  if (schema.type && !checkType(value, schema.type)) { errors.push({ code: 'TYPE_MISMATCH', path }); return; }
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) errors.push({ code: 'MIN_LENGTH', path });
    if (schema.format === 'uuid' && !UUID.test(value)) errors.push({ code: 'UUID_INVALID', path });
    if (schema.format === 'date-time' && (!ISO_DATE.test(value) || !Number.isFinite(Date.parse(value)))) errors.push({ code: 'DATETIME_INVALID', path });
    if (schema.pattern && !(new RegExp(schema.pattern)).test(value)) errors.push({ code: 'PATTERN_MISMATCH', path });
  }
  if (typeof value === 'number' && schema.minimum !== undefined && value < schema.minimum) errors.push({ code: 'BELOW_MINIMUM', path });
  if (Array.isArray(value)) {
    if (schema.uniqueItems && new Set(value.map(v => JSON.stringify(v))).size !== value.length) errors.push({ code: 'ARRAY_ITEMS_NOT_UNIQUE', path });
    if (schema.items) value.forEach((item, index) => validateSchemaNode(item, schema.items, path + '[' + index + ']', errors));
  }
  if (isObject(value)) {
    for (const key of schema.required ?? []) if (!own(value, key)) errors.push({ code: 'REQUIRED_PROPERTY_MISSING', path: path + '.' + key });
    if (schema.additionalProperties === false) for (const key of Object.keys(value)) if (!own(schema.properties ?? {}, key)) errors.push({ code: 'UNKNOWN_PROPERTY', path: path + '.' + key });
    for (const [key, childSchema] of Object.entries(schema.properties ?? {})) if (own(value, key)) validateSchemaNode(value[key], childSchema, path + '.' + key, errors);
  }
}

/** Full local validation for the committed WaveRadar envelope schema subset. */
export function validateEventAgainstSchema(event, schema) {
  const errors = [];
  validateSchemaNode(event, schema, '$', errors);
  return errors;
}

/** A parsed envelope cannot prove a hash of original raw bytes. Never conflate raw and canonical hashes. */
export function evaluateMirrorEvent(event, schema) {
  const schemaErrors = validateEventAgainstSchema(event, schema);
  const blockers = [];
  if (!isObject(event)) return { status: 'REJECTED', schemaErrors, blockers: [], operationalEligible: false };
  const provenance = event.provenance ?? {};
  const evidence = event.evidence ?? {};
  if (event.timing?.observed_at == null) blockers.push('SOURCE_OBSERVATION_TIME_UNAVAILABLE');
  if (event.timing?.observed_clock_domain === 'UNKNOWN') blockers.push('SOURCE_CLOCK_DOMAIN_UNKNOWN');
  if (provenance.evidence_class === 'SIMULATED') blockers.push('SIMULATED_EVIDENCE_TEST_ONLY');
  if (!['MEASURED','FEDERATED_MEASURED'].includes(provenance.evidence_class)) blockers.push('EVIDENCE_CLASS_NOT_MEASURED');
  if (provenance.integrity_state !== 'VERIFIED') blockers.push('INTEGRITY_NOT_VERIFIED');
  if (!evidence.raw_payload_ref || !evidence.raw_payload_sha256) blockers.push('RAW_BYTES_NOT_AVAILABLE_FOR_DIGEST_RECHECK');
  if (!evidence.canonical_payload_sha256) blockers.push('CANONICAL_PAYLOAD_DIGEST_MISSING');
  const canonicalDigest = isObject(event.payload?.data) ? sha256CanonicalJson(event.payload.data) : null;
  const canonicalDigestVerified = Boolean(canonicalDigest && evidence.canonical_payload_sha256 && canonicalDigest === evidence.canonical_payload_sha256.toLowerCase());
  if (evidence.canonical_payload_sha256 && !canonicalDigestVerified) schemaErrors.push({ code: 'CANONICAL_PAYLOAD_DIGEST_MISMATCH', path: '$.evidence.canonical_payload_sha256' });
  const status = schemaErrors.length ? 'REJECTED' : blockers.length ? 'BLOCKED' : 'PASS';
  return {
    eventId: event.event_id,
    status,
    schemaErrors,
    blockers,
    evidenceClass: provenance.evidence_class ?? 'UNKNOWN',
    integrityState: provenance.integrity_state ?? 'UNASSESSED',
    canonicalPayloadDigestVerified: canonicalDigestVerified,
    rawPayloadDigestStatus: 'NOT_RECHECKED_NO_RAW_BYTES',
    operationalEligible: false,
    claimsAllowed: ['envelope_schema_validated', ...(canonicalDigestVerified ? ['canonical_payload_digest_matches'] : [])],
    claimsProhibited: ['raw_payload_digest_verified','sensor_accuracy','spatial_accuracy','independent_ground_truth','operational_readiness','life_safety_certification'],
  };
}

const REMEDIATIONS = [
  { when: 'SOURCE_OBSERVATION_TIME_UNAVAILABLE', agent: 'Evidence Auditor', capability: 'source-clock-provenance', title: 'Resolve missing source observation time', acceptance: ['source observed_at is present or explicitly unavailable at source','clock domain is documented','receipt time is not substituted for measurement time'] },
  { when: 'SOURCE_CLOCK_DOMAIN_UNKNOWN', agent: 'Evidence Auditor', capability: 'clock-domain-normalization', title: 'Establish source clock domain', acceptance: ['clock domain is identified','uncertainty is represented','cross-clock conversion has a tested method'] },
  { when: 'SIMULATED_EVIDENCE_TEST_ONLY', agent: 'Test Designer', capability: 'simulation-separation', title: 'Keep simulation isolated from measured evidence', acceptance: ['simulation fixtures remain labelled SIMULATED','no evidence promotion occurs','negative tests prove isolation'] },
  { when: 'INTEGRITY_NOT_VERIFIED', agent: 'Evidence Auditor', capability: 'integrity-attestation', title: 'Establish verifiable integrity attestation', acceptance: ['trusted verifier identity is available','raw bytes are retrievable','digest is independently recomputed'] },
  { when: 'RAW_BYTES_NOT_AVAILABLE_FOR_DIGEST_RECHECK', agent: 'Implementation Builder', capability: 'raw-evidence-retrieval', title: 'Provide immutable raw evidence retrieval', acceptance: ['raw bytes can be retrieved by immutable reference','SHA-256 is computed over exact raw bytes','retrieval is read-only and auditable'] },
  { when: 'CANONICAL_PAYLOAD_DIGEST_MISSING', agent: 'Implementation Builder', capability: 'canonical-payload-digest', title: 'Add canonical payload digest', acceptance: ['canonicalization is versioned','digest matches deterministic test vectors','raw and canonical digests remain separate'] },
];

export function planMirrorWork(report) {
  const findings = new Set((report?.rows ?? []).flatMap(row => [...(row.blockers ?? []), ...(row.schemaErrors ?? []).map(e => e.code)]));
  const tasks = REMEDIATIONS.filter(rule => findings.has(rule.when)).map(rule => ({
    taskId: 'mirror-' + rule.capability,
    title: rule.title,
    assignedRole: rule.agent,
    capability: rule.capability,
    trigger: rule.when,
    acceptanceCriteria: rule.acceptance,
    status: 'READY_FOR_AGENT',
    branchRequired: true,
    requiredEvidence: ['source_commit','changed_files','test_command','exit_code','test_artifact','review_findings'],
    forbiddenActions: ['MERGE','DEPLOY','SUBMIT','PURCHASE','DELETE_SOURCE_EVIDENCE','PROMOTE_EVIDENCE','CONTROL_PHYSICAL_EQUIPMENT'],
  }));
  return { plannerVersion: '1.0.0', generatedFrom: 'MIRROR_FINDINGS_ONLY', taskCount: tasks.length, tasks, noAutonomousPromotion: true };
}

export function evaluateMirrorBatch(events, schema) {
  const rows = (Array.isArray(events) ? events : []).map(event => evaluateMirrorEvent(event, schema));
  const status = rows.some(row => row.status === 'REJECTED') ? 'FAIL' : rows.some(row => row.status === 'BLOCKED') ? 'BLOCKED' : rows.length ? 'PASS' : 'NOT_TESTED';
  const report = {
    mirrorVersion: '2.0.0',
    status,
    total: rows.length,
    pass: rows.filter(row => row.status === 'PASS').length,
    blocked: rows.filter(row => row.status === 'BLOCKED').length,
    rejected: rows.filter(row => row.status === 'REJECTED').length,
    operationalEligible: 0,
    rows,
    statement: 'This report validates only the named software and data-contract checks. It does not establish raw-byte authenticity, physical accuracy, independent ground truth or operational readiness.',
  };
  report.developmentPlan = planMirrorWork(report);
  report.runDigest = sha256CanonicalJson({ mirrorVersion: report.mirrorVersion, rows, developmentPlan: report.developmentPlan });
  return report;
}
