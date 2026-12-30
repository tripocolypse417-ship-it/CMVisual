import assert from 'node:assert/strict';
import { createEvidenceStoreClient } from '../src/lib/nativeEvidenceStore.js';
import { buildPersistableLebanonSnapshot } from '../src/lib/lebanonTwin/snapshotPersistence.js';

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
const now = Date.parse('2026-12-30T12:00:00.000Z');
const snapshot = buildPersistableLebanonSnapshot({
  snapshotId: 'lebanon-snapshot-1',
  capturedAt: '2026-12-30T00:00:00.000Z',
  now,
  layers: {
    usgsIndex: {
      metadata: {
        source: 'USGS 3DEP coverage index',
        source_id: 'usgs-3dep-index',
        source_url: 'https://www.usgs.gov/3d-elevation-program',
        license: 'Public domain',
        rights_state: 'APPROVED',
        persistence_allowed: true,
        offline_cache_allowed: true,
        derivatives_allowed: false,
        redistribution_allowed: false,
        commercial_use_allowed: false,
        terms_url: 'https://www.usgs.gov/3d-elevation-program/about-3dep-products-services',
        rights_reviewed_at: '2026-12-29T00:00:00.000Z',
        rights_expiry: null,
        rights_review_reference: 'USGS terms review',
      },
      features: [{ type: 'Feature', id: 'coverage-1', properties: {}, geometry: null }],
    },
  },
});
assert.equal((await store.storeSnapshot(snapshot)).inserted, 1);
assert.deepEqual(calls[2], ['storeSnapshot', { snapshot }]);
const forgedFlags = { snapshot_id: 'forged', persistence_allowed: true, offline_cache_allowed: true };
await assert.rejects(() => store.storeSnapshot(forgedFlags), /SNAPSHOT_SCHEMA_INVALID/);
const alteredManifest = structuredClone(snapshot);
alteredManifest.source_manifest[0] = { ...alteredManifest.source_manifest[0], license: 'Different license' };
await assert.rejects(() => store.storeSnapshot(alteredManifest), /SNAPSHOT_SOURCE_MANIFEST_MISMATCH/);
const alteredCount = structuredClone(snapshot);
alteredCount.feature_count = 99;
await assert.rejects(() => store.storeSnapshot(alteredCount), /SNAPSHOT_FEATURE_COUNT_MISMATCH/);
const nonJsonPayload = structuredClone(snapshot);
nonJsonPayload.authorized_layers[0].features[0].properties.invalid = undefined;
await assert.rejects(() => store.storeSnapshot(nonJsonPayload), /SNAPSHOT_NOT_JSON_SAFE/);
assert.equal((await store.readSnapshot('lebanon-snapshot-1')).found, true);
assert.deepEqual(calls[3], ['readSnapshot', { snapshotId: 'lebanon-snapshot-1' }]);
await store.listSnapshots({ regionId: 'lebanon-mo-us', limit: 10 });
assert.deepEqual(calls[4], ['listSnapshots', { regionId: 'lebanon-mo-us', limit: 10 }]);
await assert.rejects(() => store.storeSnapshot({ persistence_allowed: false, offline_cache_allowed: true }), /SNAPSHOT_SCHEMA_INVALID/);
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
