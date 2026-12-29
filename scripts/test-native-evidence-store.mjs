import assert from 'node:assert/strict';
import { createEvidenceStoreClient } from '../src/lib/nativeEvidenceStore.js';

const calls = [];
const plugin = {
  async appendEvents(input) { calls.push(['append', input]); return { inserted: input.events.length, duplicates: 0, collisions: [], invalidIndexes: [], storage: 'ANDROID_APP_PRIVATE_SQLITE' }; },
  async readEvents(input) { calls.push(['read', input]); return { events: [], nextSequence: input.afterSequence, limit: input.limit }; },
  async storeTwinSnapshot(input) { calls.push(['storeSnapshot', input]); return { inserted: 1, snapshotId: input.snapshot.snapshot_id }; },
  async readTwinSnapshot(input) { calls.push(['readSnapshot', input]); return { found: true, snapshot: { snapshot_id: input.snapshotId } }; },
  async listTwinSnapshots(input) { calls.push(['listSnapshots', input]); return { snapshots: [] }; },
  async getStatus() { return { eventCount: 2, payloadEncryptedAtRest: true, metadataEncryptedAtRest: false, keyStorage: 'ANDROID_KEYSTORE' }; },
};
const store = createEvidenceStoreClient(plugin);
const batch = [{ eventId: 'e1', incidentId: 'i1' }, { eventId: 'e2', incidentId: 'i1' }];
const appended = await store.append(batch);
assert.equal(appended.inserted, 2);
assert.equal(calls[0][0], 'append');
await store.read({ incidentId: 'i1', afterSequence: 3, limit: 50 });
assert.deepEqual(calls[1], ['read', { incidentId: 'i1', afterSequence: 3, limit: 50 }]);
assert.equal((await store.status()).payloadEncryptedAtRest, true);
assert.equal((await store.status()).metadataEncryptedAtRest, false);
const snapshot = { snapshot_id: 'lebanon-snapshot-1', persistence_allowed: true, offline_cache_allowed: true };
assert.equal((await store.storeSnapshot(snapshot)).inserted, 1);
assert.deepEqual(calls[2], ['storeSnapshot', { snapshot }]);
assert.equal((await store.readSnapshot('lebanon-snapshot-1')).found, true);
assert.deepEqual(calls[3], ['readSnapshot', { snapshotId: 'lebanon-snapshot-1' }]);
await store.listSnapshots({ regionId: 'lebanon-mo-us', limit: 10 });
assert.deepEqual(calls[4], ['listSnapshots', { regionId: 'lebanon-mo-us', limit: 10 }]);
await assert.rejects(() => store.storeSnapshot({ persistence_allowed: false, offline_cache_allowed: true }), /rights-authorized/);
await assert.rejects(() => store.readSnapshot(''), /snapshotId is required/);
await assert.rejects(() => store.listSnapshots({ limit: 51 }), /between 1 and 50/);
await assert.rejects(() => store.append([]), /between 1 and 500/);
await assert.rejects(() => store.append([{ eventId: 'x' }]), /eventId and incidentId/);
await assert.rejects(() => store.read({ incidentId: 'i1', afterSequence: -1 }), /non-negative/);
await assert.rejects(() => store.read({ incidentId: 'i1', limit: 501 }), /between 1 and 500/);
const unavailable = createEvidenceStoreClient({});
assert.equal((await unavailable.append(batch)).available, false);
assert.equal((await unavailable.read({ incidentId: 'i1' })).available, false);
assert.equal((await unavailable.status()).available, false);
assert.equal((await unavailable.storeSnapshot(snapshot)).available, false);
assert.equal((await unavailable.readSnapshot('snapshot-1')).available, false);
assert.equal((await unavailable.listSnapshots()).available, false);
console.log('WaveRadar native evidence store bridge contract: PASS');
