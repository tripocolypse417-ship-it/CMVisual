import assert from 'node:assert/strict';
import { buildLebanonEvidenceLedgerProjection, buildLebanonTemporalEvidenceProjection } from '../src/lib/lebanonTemporalEvidenceBridge.js';

const evidenceLedger = {
  events: [
    {
      eventId: 'sqlite-event-1', eventType: 'OBSERVATION', incidentId: 'incident-1',
      coordinateFrame: 'WGS84',
      sourceId: 'android-device-1', sequence: 1,
      capturedAt: Date.parse('2026-12-29T11:59:00.000Z'),
      receivedAt: Date.parse('2026-12-29T12:00:00.000Z'),
      clockDomain: 'UNIX_EPOCH_MILLISECONDS', evidenceClass: 'MEASURED',
      integrityState: 'UNASSESSED', sourceEventIds: [],
      payload: {
        twin_region_id: 'lebanon-mo-us',
        region_assignment_method: 'OPERATOR_DECLARED',
        event_kind: 'KNOWN_POINT_COMPARISON',
        comparisonMethod: 'HAVERSINE_WGS84_HORIZONTAL_RESIDUAL',
        referenceSource: 'survey-control-point-A',
        referenceCoordinates: { latitude: 37.68, longitude: -92.66, accuracyMeters: 0.5 },
        horizontalErrorMeters: 8.8,
        combinedUncertaintyMeters: 8.9,
        location: {
          latitude: 37.68, longitude: -92.66, accuracy_m: 8.5,
          captured_at: '2026-12-29T11:59:00.000Z',
          clock_domain: 'UTC_UNIX', source: 'BROWSER_GEOLOCATION',
          evidence_class: 'MEASURED', calibration_status: 'UNVERIFIED',
        },
      },
    },
    {
      eventId: 'sqlite-event-2', eventType: 'OBSERVATION', incidentId: 'incident-1',
      sourceId: 'android-device-1', sequence: 2,
      capturedAt: 123456, receivedAt: null,
      clockDomain: 'DEVICE_MONOTONIC', evidenceClass: 'UNKNOWN',
      integrityState: 'UNASSESSED', sourceEventIds: [],
      payload: {},
    },
  ],
  rejected: [],
};
const ledgerProjection = buildLebanonEvidenceLedgerProjection(evidenceLedger);
assert.equal(ledgerProjection.event_count, 2);
assert.equal(ledgerProjection.lebanon_declared_event_count, 1);
assert.equal(ledgerProjection.unassigned_event_count, 1);
assert.equal(ledgerProjection.events[0].timeline_at, '2026-12-29T11:59:00.000Z');
assert.equal(ledgerProjection.events[0].region_assignment_method, 'OPERATOR_DECLARED');
assert.equal(ledgerProjection.events[0].event_kind, 'KNOWN_POINT_COMPARISON');
assert.equal(ledgerProjection.events[0].spatial.coordinate_reference_system, 'EPSG:4326');
assert.equal(ledgerProjection.events[0].spatial.latitude, 37.68);
assert.equal(ledgerProjection.events[0].spatial.uncertainty_m, 8.5);
assert.equal(ledgerProjection.events[0].spatial.calibration_status, 'UNVERIFIED');
assert.equal(ledgerProjection.events[0].control_point.verification_status, 'OPERATOR_SUPPLIED_UNVERIFIED');
assert.equal(ledgerProjection.events[0].control_point.source, 'survey-control-point-A');
assert.equal(ledgerProjection.events[0].control_point.horizontal_error_m, 8.8);
const invalidControlPointLedger = {
  events: [{
    ...evidenceLedger.events[0],
    payload: {
      ...evidenceLedger.events[0].payload,
      referenceCoordinates: { latitude: 91, longitude: -92.66, accuracyMeters: 0.5 },
    },
  }],
  rejected: [],
};
assert.equal(buildLebanonEvidenceLedgerProjection(invalidControlPointLedger).events[0].control_point, null);
const badGnssLedger = {
  events: [{
    ...evidenceLedger.events[0],
    payload: { ...evidenceLedger.events[0].payload, location: { ...evidenceLedger.events[0].payload.location, accuracy_m: -1 } },
  }],
  rejected: [],
};
assert.equal(buildLebanonEvidenceLedgerProjection(badGnssLedger).events[0].spatial, null);
const wrongFrameLedger = {
  events: [{ ...evidenceLedger.events[0], coordinateFrame: 'LOCAL_SENSOR_FRAME' }],
  rejected: [],
};
assert.equal(buildLebanonEvidenceLedgerProjection(wrongFrameLedger).events[0].spatial, null);
assert.equal(buildLebanonEvidenceLedgerProjection(wrongFrameLedger).events[0].control_point, null);
const staleGnssLedger = {
  events: [{
    ...evidenceLedger.events[0],
    payload: {
      ...evidenceLedger.events[0].payload,
      location: { ...evidenceLedger.events[0].payload.location, captured_at: '2026-12-29T11:58:00.000Z' },
    },
  }],
  rejected: [],
};
assert.equal(buildLebanonEvidenceLedgerProjection(staleGnssLedger).events[0].spatial, null);
assert.equal(buildLebanonEvidenceLedgerProjection(staleGnssLedger).events[0].control_point, null);
const futureGnssLedger = {
  events: [{
    ...evidenceLedger.events[0],
    payload: {
      ...evidenceLedger.events[0].payload,
      location: { ...evidenceLedger.events[0].payload.location, captured_at: '2026-12-29T12:01:00.000Z' },
    },
  }],
  rejected: [],
};
assert.equal(buildLebanonEvidenceLedgerProjection(futureGnssLedger).events[0].spatial, null);
assert.equal(ledgerProjection.events[1].timeline_at, null);
assert.equal(ledgerProjection.events[1].received_at, null);
assert.equal(ledgerProjection.operational_eligibility, false);
assert.ok(Object.isFrozen(ledgerProjection.events));
assert.ok(Object.isFrozen(ledgerProjection.events[0].payload));

const base = {
  schema_version: '1.0.0',
  event_id: '123e4567-e89b-42d3-a456-426614174000',
  event_type: 'OBSERVATION',
  incident_id: null,
  source: { source_id: 'test-device', source_type: 'PHONE', adapter_id: 'test-adapter', adapter_version: '1.0.0' },
  timing: { observed_at: '2026-12-29T11:59:00.000Z', observed_clock_domain: 'UTC_UNIX', observed_monotonic_ns: null, received_at: '2026-12-29T12:00:00.000Z' },
  provenance: { evidence_class: 'MEASURED', integrity_state: 'UNASSESSED', collection_method: 'TEST_FIXTURE' },
  spatial: null,
  payload: { payload_schema: 'test.observation.v1', data: { twin_region_id: 'lebanon-mo-us' } },
  evidence: { raw_payload_ref: null, raw_payload_sha256: null, retention_class: 'RESEARCH', redaction_applied: false },
  quality: null,
};

const sessionScoped = structuredClone(base);
sessionScoped.session_id = 'session-2026-12-29';
assert.equal(buildLebanonTemporalEvidenceProjection([sessionScoped]).event_count, 1);
const invalidSession = structuredClone(base);
invalidSession.session_id = 42;
assert.equal(buildLebanonTemporalEvidenceProjection([invalidSession]).rejected[0].reason, 'SESSION_ID_INVALID');

const accepted = buildLebanonTemporalEvidenceProjection([base]);
assert.equal(accepted.event_count, 1);
assert.equal(accepted.lebanon_declared_event_count, 1);
assert.equal(accepted.events[0].timeline_at, '2026-12-29T11:59:00.000Z');
assert.equal(accepted.quality_status, 'NOT_ASSESSED');
assert.equal(accepted.operational_eligibility, false);
assert.ok(Object.isFrozen(accepted));
assert.ok(Object.isFrozen(accepted.events));
assert.ok(Object.isFrozen(accepted.events[0]));
assert.ok(Object.isFrozen(accepted.events[0].envelope));
assert.ok(Object.isFrozen(accepted.events[0].envelope.payload.data));
assert.throws(() => { accepted.events[0].envelope.payload.data.twin_region_id = 'other-region'; }, TypeError);

const unknownRetention = structuredClone(base);
unknownRetention.evidence.retention_class = 'UNKNOWN';
assert.equal(buildLebanonTemporalEvidenceProjection([unknownRetention]).event_count, 1);

const badRetention = structuredClone(base);
badRetention.evidence.retention_class = 'TEST';
assert.equal(buildLebanonTemporalEvidenceProjection([badRetention]).rejected[0].reason, 'EVIDENCE_INVALID');

const missingObservedAt = structuredClone(base);
delete missingObservedAt.timing.observed_at;
assert.equal(buildLebanonTemporalEvidenceProjection([missingObservedAt]).rejected[0].reason, 'OBSERVED_AT_REQUIRED');

const unknownTopLevel = { ...base, invented_field: true };
assert.equal(buildLebanonTemporalEvidenceProjection([unknownTopLevel]).rejected[0].reason, 'EVENT_PROPERTIES_INVALID');
const invalidOptionalSource = structuredClone(base);
invalidOptionalSource.source.device_id = { spoofed: true };
assert.equal(buildLebanonTemporalEvidenceProjection([invalidOptionalSource]).rejected[0].reason, 'SOURCE_OPTIONAL_FIELD_INVALID');

const invalidTimingUncertainty = structuredClone(base);
invalidTimingUncertainty.timing.clock_uncertainty_ms = -1;
assert.equal(buildLebanonTemporalEvidenceProjection([invalidTimingUncertainty]).rejected[0].reason, 'TIMING_OPTIONAL_FIELD_INVALID');

const duplicateParentIds = structuredClone(base);
duplicateParentIds.provenance.parent_event_ids = [
  '123e4567-e89b-42d3-a456-426614174000',
  '123e4567-e89b-42d3-a456-426614174000',
];
assert.equal(buildLebanonTemporalEvidenceProjection([duplicateParentIds]).rejected[0].reason, 'PARENT_EVENT_IDS_INVALID');

const invalidPayloadRef = structuredClone(base);
invalidPayloadRef.evidence.raw_payload_ref = 42;
assert.equal(buildLebanonTemporalEvidenceProjection([invalidPayloadRef]).rejected[0].reason, 'RAW_PAYLOAD_REF_INVALID');

const invalidContentType = structuredClone(base);
invalidContentType.evidence.content_type = false;
assert.equal(buildLebanonTemporalEvidenceProjection([invalidContentType]).rejected[0].reason, 'CONTENT_TYPE_INVALID');

const invalidQuality = structuredClone(base);
invalidQuality.quality = { status: 'CERTIFIED' };
assert.equal(buildLebanonTemporalEvidenceProjection([invalidQuality]).rejected[0].reason, 'QUALITY_STATUS_INVALID');

const invalidQualityReasons = structuredClone(base);
invalidQualityReasons.quality = { reason_codes: ['DUPLICATE', 'DUPLICATE'] };
assert.equal(buildLebanonTemporalEvidenceProjection([invalidQualityReasons]).rejected[0].reason, 'QUALITY_REASON_CODES_INVALID');

const nonFinitePosition = structuredClone(base);
nonFinitePosition.spatial = { position: { x: Infinity, y: 0, z: 0, unit: 'm' } };
assert.equal(buildLebanonTemporalEvidenceProjection([nonFinitePosition]).rejected[0].reason, 'EVENT_NOT_JSON_SAFE');

const duplicate = buildLebanonTemporalEvidenceProjection([base, base]);
assert.equal(duplicate.event_count, 1);
assert.equal(duplicate.rejected[0].reason, 'DUPLICATE_EVENT_ID');

const unassigned = structuredClone(base);
unassigned.payload.data = {};
assert.equal(buildLebanonTemporalEvidenceProjection([unassigned]).unassigned_event_count, 1);

const otherRegion = structuredClone(base);
otherRegion.payload.data.twin_region_id = 'other-region';
assert.equal(buildLebanonTemporalEvidenceProjection([otherRegion]).events[0].region_scope, 'OTHER_REGION');

const undefinedSchemaValue = structuredClone(base);
undefinedSchemaValue.timing.observed_at = undefined;
assert.equal(buildLebanonTemporalEvidenceProjection([undefinedSchemaValue]).rejected[0].reason, 'EVENT_NOT_JSON_SAFE');

const remoteClockTimestamp = structuredClone(base);
remoteClockTimestamp.timing.observed_clock_domain = 'REMOTE_CLOCK';
remoteClockTimestamp.timing.observed_at = '2026-12-29T11:59:00.123456789123Z';
const remoteProjection = buildLebanonTemporalEvidenceProjection([remoteClockTimestamp]);
assert.equal(remoteProjection.event_count, 1);
assert.equal(remoteProjection.events[0].observed_at, '2026-12-29T11:59:00.123456789123Z');
assert.equal(remoteProjection.events[0].timeline_at, null);

const noFakeTimeline = structuredClone(base);
noFakeTimeline.timing.observed_clock_domain = 'DEVICE_MONOTONIC';
noFakeTimeline.timing.observed_at = null;
noFakeTimeline.timing.observed_monotonic_ns = 123;
assert.equal(buildLebanonTemporalEvidenceProjection([noFakeTimeline]).events[0].timeline_at, null);

console.log('Lebanon temporal bridge contract tests passed.');
