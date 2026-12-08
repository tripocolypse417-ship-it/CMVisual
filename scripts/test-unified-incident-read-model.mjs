import assert from 'node:assert/strict';
import { buildUnifiedIncidentReadModel } from '../src/lib/unifiedIncidentReadModel.js';

const incidentId = 'training-one-os';
const make = (id, received, type = 'OBSERVATION') => ({
  schema_version: '1.0.0',
  incident_id: incidentId,
  event_id: id,
  event_type: type,
  source: { source_id: 'synthetic-guardian-x', adapter_id: 'test', adapter_version: '1' },
  timing: {
    observed_at: null,
    observed_clock_domain: 'DEVICE_MONOTONIC',
    observed_monotonic_ns: 1000000,
    received_at: received,
  },
  provenance: {
    evidence_class: 'SIMULATED', integrity_state: 'UNASSESSED',
    collection_method: 'SYNTHETIC_FIXTURE', parent_event_ids: [],
  },
  spatial: { pose_status: 'UNAVAILABLE', position: null },
  evidence: { raw_payload_ref: null, raw_payload_sha256: null },
  payload: { data: { source: 'synthetic', value: id } },
});
const first = make('event-01', '2026-11-22T02:00:00Z');
const pending = make('event-02', '2026-11-22T02:01:00Z', 'PREDICTION');
const reference = JSON.stringify([first, pending]);

// Local sees both originals offline. Command only sees records durably
// accepted by Core; source receive time may be much earlier.
const snapshot = buildUnifiedIncidentReadModel({
  incidentId,
  localEnvelopes: [first, pending],
  coreEvents: [{ envelope: structuredClone(first), serverAcceptedAt: '2026-11-22T02:10:00Z' }],
  asKnownAt: '2026-11-22T02:05:00Z',
});
assert.equal(snapshot.ok, true);
assert.deepEqual(snapshot.field.shared.map(x => x.eventId), ['event-01']);
assert.deepEqual(snapshot.command.shared.map(x => x.eventId), ['event-01']);
assert.deepEqual(snapshot.field.pendingLocal.map(x => x.eventId), ['event-02']);
assert.equal(snapshot.replay.asKnownThen.length, 0, 'delayed sync must not rewrite historical Command knowledge');
assert.equal(snapshot.replay.bestCurrentReconstruction.length, 1);
assert.equal(snapshot.field.shared[0].receivedAt, '2026-11-22T02:00:00.000Z', 'source/client received time preserved');
assert.equal(snapshot.field.shared[0].serverAcceptedAt, '2026-11-22T02:10:00.000Z');
assert.equal(snapshot.field.shared[0].capturedAt, null, 'monotonic source time is not wall UTC');
assert.equal(snapshot.field.shared[0].evidenceClass, 'SIMULATED');
assert.equal(snapshot.field.shared[0].integrityState, 'UNASSESSED');
assert.equal(snapshot.field.shared[0].provenance.independentValidation, false);
assert.equal(snapshot.field.shared[0].payload.originalEnvelope.spatial.pose_status, 'UNAVAILABLE');
assert.equal(snapshot.command.shared[0].payload.originalEnvelope.spatial.position, null);
assert.equal(JSON.stringify([first, pending]), reference, 'original source records unchanged');

// Read models are isolated copies, not independent stores or mutable authority.
snapshot.field.shared[0].payload.originalEnvelope.source.source_id = 'altered-ui';
assert.equal(snapshot.command.shared[0].sourceId, 'synthetic-guardian-x');
assert.equal(snapshot.replay.bestCurrentReconstruction[0].payload.originalEnvelope.source.source_id, 'synthetic-guardian-x');

// Correct server cutoff, not client receipt time.
const postSync = buildUnifiedIncidentReadModel({
  incidentId, localEnvelopes: [first],
  coreEvents: [{ envelope: first, serverAcceptedAt: '2026-11-22T02:10:00Z' }],
  asKnownAt: '2026-11-22T02:11:00Z',
});
assert.deepEqual(postSync.replay.asKnownThen.map(x => x.eventId), ['event-01']);

// No Core events means no shared command facts, even when a phone has local measurements.
const offline = buildUnifiedIncidentReadModel({ incidentId, localEnvelopes: [first, pending] });
assert.equal(offline.field.pendingLocal.length, 2);
assert.equal(offline.command.shared.length, 0);

// Reject missing or forged-looking server time, rather than using local timestamp.
const invalidReceipt = buildUnifiedIncidentReadModel({
  incidentId,
  coreEvents: [{ envelope: first, serverAcceptedAt: '2026-11-22T02:00:00' }],
});
assert.equal(invalidReceipt.command.shared.length, 0);
assert.equal(invalidReceipt.quarantine[0].reason, 'TRUSTED_SERVER_RECEIPT_REQUIRED');

// Same ID + different content must not silently win.
const altered = structuredClone(first);
altered.payload.data.value = 'tampered';
const collided = buildUnifiedIncidentReadModel({
  incidentId,
  localEnvelopes: [first],
  coreEvents: [{ envelope: altered, serverAcceptedAt: '2026-11-22T02:10:00Z' }],
});
assert.equal(collided.command.shared.length, 0);
assert.equal(collided.field.pendingLocal.length, 0);
assert.equal(collided.quarantine[0].reason, 'LOCAL_CORE_ID_CONTENT_CONFLICT');

const serverConflict = buildUnifiedIncidentReadModel({
  incidentId,
  coreEvents: [
    { envelope: first, serverAcceptedAt: '2026-11-22T02:10:00Z' },
    { envelope: altered, serverAcceptedAt: '2026-11-22T02:10:00Z' },
  ],
});
assert.equal(serverConflict.command.shared.length, 0);
assert.equal(serverConflict.quarantine[0].reason, 'CORE_ID_CONTENT_OR_TIME_CONFLICT');

const wrongIncident = structuredClone(first);
wrongIncident.incident_id = 'other-incident';
assert.equal(buildUnifiedIncidentReadModel({
  incidentId, localEnvelopes: [wrongIncident],
}).quarantine[0].reason, 'INCIDENT_ID_MISMATCH_OR_MISSING');

const unsupported = structuredClone(first);
unsupported.event_type = 'SCENE_ENTITY_UPSERT';
assert.equal(buildUnifiedIncidentReadModel({
  incidentId, localEnvelopes: [unsupported],
}).quarantine[0].reason, 'UNSUPPORTED_EVENT_TYPE');

// No input-validation bypasses for an invalid cutoff or nonarray stream.
assert.equal(buildUnifiedIncidentReadModel({
  incidentId, asKnownAt: 'yesterday',
}).reason, 'INVALID_KNOWLEDGE_CUTOFF');
assert.equal(buildUnifiedIncidentReadModel({
  incidentId, coreEvents: {},
}).reason, 'ARRAY_INPUTS_REQUIRED');

// Different key order is still the same original JSON content.
const reordered = {
  payload: first.payload, evidence: first.evidence, spatial: first.spatial,
  provenance: first.provenance, timing: first.timing, source: first.source,
  event_type: first.event_type, event_id: first.event_id,
  incident_id: first.incident_id, schema_version: first.schema_version,
};
const reorderedModel = buildUnifiedIncidentReadModel({
  incidentId, localEnvelopes: [first],
  coreEvents: [{ envelope: reordered, serverAcceptedAt: '2026-11-22T02:10:00Z' }],
});
assert.equal(reorderedModel.command.shared.length, 1);
assert.equal(reorderedModel.quarantine.length, 0);

// Preserve sub-millisecond acceptance boundaries and same-instant offsets.
const later = make('event-micro-later', '2026-11-22T02:00:00Z');
const earlier = make('event-micro-earlier', '2026-11-22T02:00:00Z');
const precision = buildUnifiedIncidentReadModel({
  incidentId,
  coreEvents: [
    { envelope: later, serverAcceptedAt: '2026-11-22T02:10:00.000001Z' },
    { envelope: earlier, serverAcceptedAt: '2026-11-22T02:10:00Z' },
  ],
  asKnownAt: '2026-11-22T02:10:00.000Z',
});
assert.deepEqual(precision.command.shared.map(x => x.eventId), ['event-micro-earlier', 'event-micro-later']);
assert.deepEqual(precision.replay.asKnownThen.map(x => x.eventId), ['event-micro-earlier']);
assert.equal(precision.command.shared[1].serverAcceptedAt, '2026-11-22T02:10:00.000001Z');
const boundary = buildUnifiedIncidentReadModel({
  incidentId,
  coreEvents: [
    { envelope: later, serverAcceptedAt: '2026-11-22T02:10:00.000001Z' },
    { envelope: later, serverAcceptedAt: '2026-11-21T20:10:00.000001-06:00' },
  ],
  asKnownAt: '2026-11-22T02:10:00.000001Z',
});
assert.equal(boundary.replay.asKnownThen.length, 1);
assert.equal(boundary.quarantine.length, 0);
const timeConflict = buildUnifiedIncidentReadModel({
  incidentId,
  coreEvents: [
    { envelope: later, serverAcceptedAt: '2026-11-22T02:10:00.000001Z' },
    { envelope: later, serverAcceptedAt: '2026-11-22T02:10:00.000002Z' },
  ],
});
assert.equal(timeConflict.command.shared.length, 0);
assert.equal(timeConflict.quarantine[0].reason, 'CORE_ID_CONTENT_OR_TIME_CONFLICT');
for (const invalid of [
  '2026-02-30T02:10:00Z', '2026-11-22T24:00:00Z',
  '2026-11-22T02:10:00-00:00', '2026-11-22T02:10:00.0000001Z',
  '2026-11-22T02:10:00+99:00', '0000-01-01T00:00:00Z',
]) {
  assert.equal(buildUnifiedIncidentReadModel({ incidentId, asKnownAt: invalid }).reason, 'INVALID_KNOWLEDGE_CUTOFF');
  assert.equal(buildUnifiedIncidentReadModel({ incidentId, coreEvents: [
    { envelope: first, serverAcceptedAt: invalid },
  ] }).command.shared.length, 0);
}

// A later contradiction must change the current reconstruction, not the
// historical command view before that contradiction was received.
const earlyReceipt = { envelope: first, serverAcceptedAt: '2026-11-22T02:10:00Z' };
const lateReceipt = { envelope: altered, serverAcceptedAt: '2026-11-22T02:12:00Z' };
const historicalArgs = { incidentId, coreEvents: [earlyReceipt, lateReceipt] };
const beforeConflict = buildUnifiedIncidentReadModel({ ...historicalArgs, asKnownAt: '2026-11-22T02:11:00Z' });
assert.equal(beforeConflict.command.shared.length, 0);
assert.equal(beforeConflict.replay.bestCurrentReconstruction.length, 0);
assert.deepEqual(beforeConflict.replay.asKnownThen.map(x => x.eventId), ['event-01']);
assert.equal(beforeConflict.replay.historicalQuarantine.length, 0);
assert.equal(beforeConflict.replay.historicalCompleteness, 'SUPPLIED_CORE_RECEIPTS_ONLY_NOT_ARCHIVE_ATTESTED');
const atConflict = buildUnifiedIncidentReadModel({ ...historicalArgs, asKnownAt: '2026-11-22T02:12:00Z' });
assert.equal(atConflict.replay.asKnownThen.length, 0);
assert.equal(atConflict.replay.historicalQuarantine[0].reason, 'CORE_ID_CONTENT_OR_TIME_CONFLICT');
const beforeAny = buildUnifiedIncidentReadModel({ ...historicalArgs, asKnownAt: '2026-11-22T02:09:59Z' });
assert.equal(beforeAny.replay.asKnownThen.length, 0);
const reversedHistory = buildUnifiedIncidentReadModel({ ...historicalArgs, coreEvents: [lateReceipt, earlyReceipt], asKnownAt: '2026-11-22T02:11:00Z' });
assert.deepEqual(reversedHistory.replay.asKnownThen, beforeConflict.replay.asKnownThen);
// A current local conflict has no trusted historical Core receipt timestamp.
const localConflictNow = buildUnifiedIncidentReadModel({ incidentId, localEnvelopes: [altered], coreEvents: [earlyReceipt], asKnownAt: '2026-11-22T02:11:00Z' });
assert.equal(localConflictNow.command.shared.length, 0);
assert.deepEqual(localConflictNow.replay.asKnownThen.map(x => x.eventId), ['event-01']);
// An invalid receipt cannot be placed in history; it remains visible in current quarantine.
const unknownReceiptTime = buildUnifiedIncidentReadModel({ incidentId, coreEvents: [earlyReceipt, { envelope: altered, serverAcceptedAt: 'invalid' }], asKnownAt: '2026-11-22T02:11:00Z' });
assert.equal(unknownReceiptTime.replay.asKnownThen.length, 1);
assert.equal(unknownReceiptTime.quarantine[0].reason, 'TRUSTED_SERVER_RECEIPT_REQUIRED');

console.log(JSON.stringify({
  result: 'PASS',
  scope: 'SYNTHETIC_READ_ONLY_PROJECTION_ONLY',
  fieldCommandReplayCanonicalSharedIds: true,
  delayedUploadNotBackdated: true,
  microsecondCutoffAndCalendarValidation: true,
  clockDomainAndEvidenceTruthPreserved: true,
  collisionQuarantined: true,
  historicalConflictCutoffVerified: true,
  historicalCompletenessAttested: false,
  physicalSensorVerified: false,
  liveCoreIntegrationVerified: false,
  nativeSQLiteDurabilityVerified: false,
}, null, 2));
