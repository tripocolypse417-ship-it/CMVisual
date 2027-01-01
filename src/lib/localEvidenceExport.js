const DB_NAME = 'waveradar-evidence-v1';
const EXPECTED_DB_VERSION = 3;
const REQUIRED_STORES = ['events', 'deliveries'];

function fail(code) {
  return new Error(code);
}

async function openExistingEvidenceDb() {
  if (!globalThis.indexedDB || typeof indexedDB.databases !== 'function') {
    throw fail('INDEXED_DB_SAFE_ENUMERATION_UNAVAILABLE');
  }

  // IndexedDB.open(name) creates a database when absent. Enumerate first and
  // fail closed so an export attempt can never create or upgrade user storage.
  const databases = await indexedDB.databases();
  const existing = databases.find((entry) => entry.name === DB_NAME);
  if (!existing) throw fail('INDEXED_DB_EVIDENCE_DATABASE_NOT_FOUND');
  if (existing.version !== EXPECTED_DB_VERSION) {
    throw fail('INDEXED_DB_EVIDENCE_SCHEMA_VERSION_UNSUPPORTED');
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME);
    let settled = false;
    const rejectOnce = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };

    // A race or unexpected database disappearance must not create/upgrade it.
    request.onupgradeneeded = () => {
      try { request.transaction?.abort(); } catch {}
      rejectOnce(fail('INDEXED_DB_EVIDENCE_DATABASE_CHANGED_DURING_EXPORT'));
    };
    request.onerror = () => rejectOnce(request.error || fail('INDEXED_DB_READ_ONLY_OPEN_FAILED'));
    request.onblocked = () => rejectOnce(fail('INDEXED_DB_READ_ONLY_OPEN_BLOCKED'));
    request.onsuccess = () => {
      const db = request.result;
      if (db.version !== EXPECTED_DB_VERSION ||
          REQUIRED_STORES.some((store) => !db.objectStoreNames.contains(store))) {
        db.close();
        rejectOnce(fail('INDEXED_DB_EVIDENCE_SCHEMA_MISMATCH'));
        return;
      }
      if (settled) {
        db.close();
        return;
      }
      settled = true;
      resolve(db);
    };
  });
}

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function sha256(value) {
  if (!globalThis.crypto?.subtle || typeof TextEncoder === 'undefined') {
    throw fail('WEBCRYPTO_SHA256_UNAVAILABLE');
  }
  const bytes = new TextEncoder().encode(value);
  return toHex(await crypto.subtle.digest('SHA-256', bytes));
}

async function digestRecords(records) {
  return Promise.all(records.map(async (record) => ({
    sample_key: String(record.sample_key ?? ''),
    sha256: await sha256(JSON.stringify(record)),
  })));
}

/**
 * Read every local event and delivery row without requesting a schema upgrade
 * or opening a write transaction. The returned archive preserves complete
 * records, including unknown fields, and includes per-record and archive hashes.
 */
export async function exportLocalEvidenceArchive() {
  const db = await openExistingEvidenceDb();
  try {
    const snapshot = await new Promise((resolve, reject) => {
      const tx = db.transaction(REQUIRED_STORES, 'readonly');
      const eventsRequest = tx.objectStore('events').getAll();
      const deliveriesRequest = tx.objectStore('deliveries').getAll();
      let events;
      let deliveries;
      let requestFailed = false;

      const abort = (error) => {
        if (requestFailed) return;
        requestFailed = true;
        reject(error);
        try { tx.abort(); } catch {}
      };

      eventsRequest.onsuccess = () => { events = eventsRequest.result; };
      deliveriesRequest.onsuccess = () => { deliveries = deliveriesRequest.result; };
      eventsRequest.onerror = () => abort(eventsRequest.error || fail('INDEXED_DB_EVENT_EXPORT_READ_FAILED'));
      deliveriesRequest.onerror = () => abort(deliveriesRequest.error || fail('INDEXED_DB_DELIVERY_EXPORT_READ_FAILED'));
      tx.oncomplete = () => {
        if (!requestFailed) resolve({ events, deliveries });
      };
      tx.onerror = () => abort(tx.error || fail('INDEXED_DB_EXPORT_TRANSACTION_FAILED'));
      tx.onabort = () => abort(tx.error || fail('INDEXED_DB_EXPORT_TRANSACTION_ABORTED'));
    });

    const [eventDigests, deliveryDigests] = await Promise.all([
      digestRecords(snapshot.events),
      digestRecords(snapshot.deliveries),
    ]);
    const body = {
      format: 'waveradar-local-evidence-archive',
      archive_version: 1,
      exported_at: new Date().toISOString(),
      database: { name: DB_NAME, version: db.version, stores: [...REQUIRED_STORES] },
      records: snapshot,
    };
    const manifest = {
      hash_algorithm: 'SHA-256',
      counts: {
        events: snapshot.events.length,
        deliveries: snapshot.deliveries.length,
      },
      record_digests: {
        events: eventDigests,
        deliveries: deliveryDigests,
      },
      archive_sha256: await sha256(JSON.stringify(body)),
    };
    return { ...body, manifest };
  } finally {
    db.close();
  }
}
