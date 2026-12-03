import assert from 'node:assert/strict';
import { canonicalEnvelope, prepareEnvelope, validateDeliveryReceipt, receiptTransition, isReceiptResponseContext, hasExplicitEventScope } from '../src/lib/deliveryReceiptContract.js';
const event = { event_id: 'event-1', incident_id: 'incident-1', source: { device_id: 'device-1' },
  timing: { received_at: '2026-12-01T01:00:00Z' }, provenance: { evidence_class: 'SIMULATED' }, payload: { value: 1 } };
const original = canonicalEnvelope(event);
const { digest } = await prepareEnvelope(event);
assert.equal((await prepareEnvelope({ ...event, payload: { value: 2 } })).digest === digest, false);
assert.equal((await prepareEnvelope(Object.fromEntries(Object.entries(event).reverse()))).digest, digest);
assert.throws(() => canonicalEnvelope({ invalid: NaN }));
assert.throws(() => canonicalEnvelope({ invalid: undefined }));
const endpoint = 'https://example.invalid/api/events/device-ingest';
const context = { endpoint, responseUrl: endpoint, responseOk: true, redirected: false, credentialUnchanged: true };
const receipt = { contractVersion: 1, receiptId: 'receipt-1', eventId: event.event_id, incidentId: event.incident_id,
  deviceId: event.source.device_id, envelopeSha256: digest, status: 'ACCEPTED_STORED', serverAcceptedAt: '2026-12-01T02:00:00.000001Z' };
const check = (r, c = context, e = event) => validateDeliveryReceipt(e, digest, r, c);
assert.equal(check(receipt).ok, true);
assert.equal(check(receipt).receipt.serverAcceptedAt, receipt.serverAcceptedAt);
for (const r of [null, {}, { ...receipt, eventId: 'other' }, { ...receipt, incidentId: 'other' },
  { ...receipt, deviceId: 'other' }, { ...receipt, envelopeSha256: '0'.repeat(64) },
  { ...receipt, receiptId: '' }, { ...receipt, contractVersion: 2 },
  ...[null, '2026-02-30T00:00:00Z', '2026-12-01T24:00:00Z', '2026-12-01T02:00:00', '2026-12-01T02:00:00.0000001Z'].map(serverAcceptedAt => ({ ...receipt, serverAcceptedAt })),
  { ...receipt, status: 'OK' }, { ...receipt, status: 'QUARANTINED', reason: 'bad' }]) assert.equal(check(r).ok, false);
assert.equal(check(receipt, context, { ...event, incident_id: undefined }).ok, false);
assert.equal(hasExplicitEventScope(event), true);
assert.equal(hasExplicitEventScope({ ...event, incident_id: undefined, session_id: 'session-1' }), false);
assert.equal(hasExplicitEventScope({ ...event, incident_id: ' ' }), false);
for (const c of [{}, { ...context, responseOk: false }, { ...context, redirected: true },
  { ...context, credentialUnchanged: false }, { ...context, responseUrl: 'https://other.invalid/' },
  { ...context, endpoint: 'http://example.invalid/', responseUrl: 'http://example.invalid/' }]) {
  assert.equal(isReceiptResponseContext(c), false);
  assert.equal(check(receipt, c).ok, false);
}
const pending = { status: 'PENDING', attempts: 0, server_ack: null };
const first = receiptTransition(pending, check(receipt), 'now');
assert.equal(first.outcome, 'ACKNOWLEDGED');
assert.equal(first.next.attempts, 1);
assert.equal(receiptTransition(first.next, check({ ...receipt, status: 'DUPLICATE_ALREADY_STORED' }), 'later').outcome, 'IDEMPOTENT');
assert.equal(receiptTransition(first.next, check({ ...receipt, receiptId: 'conflict' }), 'later').outcome, 'TERMINAL_CONFLICT');
assert.equal(receiptTransition(first.next, check({ ...receipt, serverAcceptedAt: '2026-12-01T03:00:00Z' }), 'later').outcome, 'TERMINAL_CONFLICT');
assert.equal(receiptTransition({ status: 'ACKNOWLEDGED', server_ack: receipt }, check(receipt), 'now').outcome, 'TERMINAL_CONFLICT');
const quarantine = check({ ...receipt, status: 'QUARANTINED', serverAcceptedAt: null, reason: 'OUT_OF_SCOPE' });
assert.equal(receiptTransition(pending, quarantine, 'now').outcome, 'QUARANTINED');
assert.equal(receiptTransition(first.next, quarantine, 'now').outcome, 'TERMINAL_CONFLICT');
assert.equal(receiptTransition(pending, check(null), 'now').changed, false);
assert.equal(canonicalEnvelope(event), original);
assert.equal(event.provenance.evidence_class, 'SIMULATED');
assert.equal(pending.status, 'PENDING');
console.log('PASS: synthetic receipt shape, scope, digest, transport-context and immutable transition contract; not live Core proof');
