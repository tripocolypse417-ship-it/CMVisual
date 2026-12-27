import 'fake-indexeddb/auto';
import { IDBObjectStore } from 'fake-indexeddb';
import assert from 'node:assert/strict';
import { appendLocalEvidenceEvent, markLocalEvidenceDelivered, holdLocalEvidence, listPendingLocalEvidenceEvents, selectUploadablePendingLocalEvidenceEvents, listLocalEvidenceEvents, getLocalEvidenceStatus } from '../src/lib/localEvidenceStore.js';
import { prepareEnvelope, canonicalEnvelope } from '../src/lib/deliveryReceiptContract.js';

const endpoint = 'https://example.invalid/api/events/device-ingest';
const context = { endpoint, responseUrl: endpoint, responseOk: true, redirected: false, credentialUnchanged: true };
function event(id) { return { event_id: id, incident_id: 'test-incident', source: { device_id: 'test-device' },
  timing: { received_at: '2026-12-01T01:00:00Z' }, provenance: { evidence_class: 'SIMULATED' }, payload: { id } }; }
async function receipt(e) { return { contractVersion: 1, receiptId: 'receipt-' + e.event_id, eventId: e.event_id,
  incidentId: e.incident_id, deviceId: e.source.device_id, envelopeSha256: (await prepareEnvelope(e)).digest,
  status: 'ACCEPTED_STORED', serverAcceptedAt: '2026-12-01T02:00:00Z' }; }

const a = event('a'), b = event('b'), c = event('c'), d = event('d');
for (const e of [a,b,c,d]) await appendLocalEvidenceEvent(e,e.event_id);
const ar = await receipt(a), br = await receipt(b), cr = await receipt(c), dr = await receipt(d);
assert.equal(await markLocalEvidenceDelivered('a', null, context), 'REJECTED');
assert.equal(await markLocalEvidenceDelivered('a', br, context), 'REJECTED');
assert.equal(await markLocalEvidenceDelivered('a', ar, { ...context, responseOk: false }), 'REJECTED');
assert.equal((await listPendingLocalEvidenceEvents()).length, 4);
assert.equal(await markLocalEvidenceDelivered('a', ar, context), 'ACKNOWLEDGED');
assert.equal(await markLocalEvidenceDelivered('a', { ...ar, status: 'DUPLICATE_ALREADY_STORED' }, context), 'IDEMPOTENT');
assert.equal(await markLocalEvidenceDelivered('a', { ...ar, receiptId: 'conflict' }, context), 'TERMINAL_CONFLICT');
assert.equal(await holdLocalEvidence('a','DEVICE_ID_MISMATCH_LOCAL_HOLD'), 'REJECTED');

// Abort a real fake-indexeddb readwrite transaction after enqueueing the put;
// the production promise must reject and the delivery row must remain pending.
const originalPut = IDBObjectStore.prototype.put;
let injected = false;
IDBObjectStore.prototype.put = function (...args) {
  const result = originalPut.apply(this,args);
  if (this.name === 'deliveries' && args[0]?.sample_key === 'b') {
    injected = true;
    this.transaction.abort();
  }
  return result;
};
try { await assert.rejects(markLocalEvidenceDelivered('b',br,context), error =>
  error?.name === 'AbortError' || /^INDEXED_DB_DELIVERY_UPDATE_(FAILED|ABORTED)$/.test(error?.message)); }
finally { IDBObjectStore.prototype.put = originalPut; }
assert.equal(injected,true);
assert.equal((await listPendingLocalEvidenceEvents()).some(x => x.sample_key === 'b'),true);
assert.deepEqual((await Promise.all([markLocalEvidenceDelivered('b',br,context),markLocalEvidenceDelivered('b',br,context)])).sort(), ['ACKNOWLEDGED','IDEMPOTENT']);
assert.equal(await markLocalEvidenceDelivered('c',{ ...cr,status:'QUARANTINED',serverAcceptedAt:null,reason:'OUT_OF_SCOPE' },context),'QUARANTINED');
assert.equal(await holdLocalEvidence('d','DEVICE_ID_MISMATCH_LOCAL_HOLD'),'LOCAL_HOLD');
assert.equal(await markLocalEvidenceDelivered('d',dr,context),'TERMINAL_CONFLICT');
const restored = await listLocalEvidenceEvents();
for (const e of [a,b,c,d]) assert.equal(canonicalEnvelope(restored.find(x => x.sample_key === e.event_id).event),canonicalEnvelope(e));
assert.equal((await getLocalEvidenceStatus()).quarantined,2);
assert.equal((await getLocalEvidenceStatus()).pending,0);
assert.equal((await getLocalEvidenceStatus()).remoteIngestion,'QUARANTINED');

// Regression: more than one page of unscoped originals must not starve a
// later properly scoped event. Selection scans past the entire ineligible prefix.
for (let i = 0; i < 105; i++) {
  const legacy = { event_id: 'legacy-' + i, source: { device_id: 'test-device' },
    session_id: 'session-not-an-incident', provenance: { evidence_class: 'SIMULATED' }, payload: { i } };
  await appendLocalEvidenceEvent(legacy, 'legacy-' + i);
}
const eligible = event('eligible-after-legacy-prefix');
await appendLocalEvidenceEvent(eligible, 'eligible-after-legacy-prefix');
const selection = await selectUploadablePendingLocalEvidenceEvents({ deviceId: 'test-device', limit: 10 });
assert.deepEqual(selection.uploadable.map(record => record.event.event_id), ['eligible-after-legacy-prefix']);
assert.equal(selection.scopeHeld, 105);
assert.deepEqual(selection.identityMismatchKeys, []);
console.log('PASS: eligible event selected after 105 unscoped pending originals; originals remain unchanged');
console.log('PASS: simulated IndexedDB transaction rollback, concurrent retry, terminal state and original preservation; not Android storage proof');
