import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { exportLocalEvidenceArchive } from '../src/lib/localEvidenceExport.js';

const name = 'waveradar-evidence-v1';
const open = (version) => new Promise((resolve, reject) => {
  const request = indexedDB.open(name, version);
  request.onupgradeneeded = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains('events')) db.createObjectStore('events', { keyPath: 'sample_key' });
    if (!db.objectStoreNames.contains('deliveries')) db.createObjectStore('deliveries', { keyPath: 'sample_key' });
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
const deleteDb = () => new Promise((resolve, reject) => {
  const request = indexedDB.deleteDatabase(name);
  request.onsuccess = resolve;
  request.onerror = () => reject(request.error);
  request.onblocked = () => reject(new Error('TEST_DELETE_BLOCKED'));
});
const seed = async () => {
  const db = await open(3);
  await new Promise((resolve, reject) => {
    const tx = db.transaction(['events', 'deliveries'], 'readwrite');
    tx.objectStore('events').put({
      sample_key: 'event-1',
      event: { event_id: 'event-1', evidence_class: 'SIMULATED', payload: { nested: true } },
      received_at: '2026-12-01T00:00:00.000Z',
      stored_at: '2026-12-01T00:00:01.000Z',
      storage_state: 'LOCAL_PERSISTED',
      unknown_preserved_field: { value: 7 },
    });
    tx.objectStore('deliveries').put({
      sample_key: 'event-1',
      status: 'PENDING',
      attempts: 2,
      updated_at: '2026-12-01T00:00:02.000Z',
      server_ack: null,
      local_hold_reason: null,
    });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  db.close();
};

await deleteDb();
await assert.rejects(exportLocalEvidenceArchive(), /DATABASE_NOT_FOUND/);
assert.equal((await indexedDB.databases()).some((entry) => entry.name === name), false,
  'export must not create a missing database');

const old = await open(2);
old.close();
await assert.rejects(exportLocalEvidenceArchive(), /SCHEMA_VERSION_UNSUPPORTED/);
await deleteDb();

await seed();
const beforeDb = await open(3);
const before = await new Promise((resolve, reject) => {
  const tx = beforeDb.transaction(['events', 'deliveries'], 'readonly');
  const a = tx.objectStore('events').getAll();
  const b = tx.objectStore('deliveries').getAll();
  tx.oncomplete = () => resolve({ events: a.result, deliveries: b.result });
  tx.onerror = () => reject(tx.error);
});
beforeDb.close();

const archive = await exportLocalEvidenceArchive();
assert.equal(archive.format, 'waveradar-local-evidence-archive');
assert.equal(archive.database.version, 3);
assert.equal(archive.manifest.counts.events, 1);
assert.equal(archive.manifest.counts.deliveries, 1);
assert.equal(archive.records.events[0].unknown_preserved_field.value, 7);
assert.match(archive.manifest.archive_sha256, /^[a-f0-9]{64}$/);
assert.match(archive.manifest.record_digests.events[0].sha256, /^[a-f0-9]{64}$/);

const afterDb = await open(3);
const after = await new Promise((resolve, reject) => {
  const tx = afterDb.transaction(['events', 'deliveries'], 'readonly');
  const a = tx.objectStore('events').getAll();
  const b = tx.objectStore('deliveries').getAll();
  tx.oncomplete = () => resolve({ events: a.result, deliveries: b.result });
  tx.onerror = () => reject(tx.error);
});
afterDb.close();
assert.deepEqual(after, before, 'export must not mutate source records');
console.log('PASS: read-only export preserves complete event/delivery rows and hashes');
console.log('PASS: absent database is not created and unsupported schema fails closed');
