import { canonicalEnvelope, prepareEnvelope, validateDeliveryReceipt, receiptTransition } from './deliveryReceiptContract.js';

const DB_NAME = 'waveradar-evidence-v1';
const STORE_NAME = 'events';
const DELIVERY_STORE = 'deliveries';
const DB_VERSION = 3;

let dbPromise;

function openEvidenceDb() {
  if (!globalThis.indexedDB) return Promise.reject(new Error('INDEXED_DB_UNAVAILABLE'));
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (upgrade) => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'sample_key' });
          store.createIndex('received_at', 'received_at', { unique: false });
          store.createIndex('event_id', 'event.event_id', { unique: true });
        }
        if (!db.objectStoreNames.contains(DELIVERY_STORE)) {
          const delivery = db.createObjectStore(DELIVERY_STORE, { keyPath: 'sample_key' });
          delivery.createIndex('status', 'status', { unique: false });
        }
        // Upgrade old local-only event records into the delivery queue without
        // modifying their immutable evidence envelopes.
        if (upgrade.oldVersion < 3) {
          const events = upgrade.target.transaction.objectStore(STORE_NAME);
          const deliveries = upgrade.target.transaction.objectStore(DELIVERY_STORE);
          const cursor = events.openCursor();
          cursor.onsuccess = () => {
            const current = cursor.result;
            if (!current) return;
            const lookup = deliveries.get(current.value.sample_key);
            lookup.onsuccess = () => {
              if (!lookup.result) {
                deliveries.put({
                  sample_key: current.value.sample_key,
                  status: 'PENDING',
                  attempts: 0,
                  updated_at: new Date().toISOString(),
                  server_ack: null,
                });
              }
              current.continue();
            };
          };
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('INDEXED_DB_OPEN_FAILED'));
      request.onblocked = () => reject(new Error('INDEXED_DB_UPGRADE_BLOCKED'));
    }).catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('INDEXED_DB_REQUEST_FAILED'));
  });
}

/**
 * Append event content once. Evidence records are never updated or deleted;
 * delivery state is tracked separately so retries cannot rewrite evidence.
 */
export async function appendLocalEvidenceEvent(event, sampleKey) {
  if (!event || typeof event !== 'object' || !event.event_id || !sampleKey) {
    throw new TypeError('event and deterministic sampleKey are required');
  }
  const db = await openEvidenceDb();
  const record = {
    sample_key: String(sampleKey),
    event,
    received_at: event.timing?.received_at || new Date().toISOString(),
    stored_at: new Date().toISOString(),
    storage_state: 'LOCAL_PERSISTED',
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_NAME, DELIVERY_STORE], 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const deliveries = tx.objectStore(DELIVERY_STORE);
    let added = false;
    tx.oncomplete = () => resolve({ added, sampleKey: record.sample_key });
    tx.onerror = () => reject(tx.error || new Error('INDEXED_DB_COMMIT_FAILED'));
    tx.onabort = () => reject(tx.error || new Error('INDEXED_DB_TRANSACTION_ABORTED'));
    const lookup = store.get(record.sample_key);
    lookup.onsuccess = () => {
      const ensurePending = () => {
        const deliveryLookup = deliveries.get(record.sample_key);
        deliveryLookup.onsuccess = () => {
          if (!deliveryLookup.result) {
            deliveries.put({
              sample_key: record.sample_key,
              status: 'PENDING',
              attempts: 0,
              updated_at: new Date().toISOString(),
              server_ack: null,
            });
          }
        };
      };
      if (!lookup.result) {
        try {
          store.add(record);
          added = true;
          ensurePending();
        } catch (error) {
          reject(error);
          try { tx.abort(); } catch {}
        }
      } else {
        ensurePending();
      }
    };
    lookup.onerror = () => {
      reject(lookup.error || new Error('INDEXED_DB_LOOKUP_FAILED'));
      try { tx.abort(); } catch {}
    };
  });
}

// Digest outside the write transaction (WebCrypto yields); compare the exact
// canonical original again INSIDE the transaction before changing delivery.
export async function markLocalEvidenceDelivered(sampleKey, serverAck, context) {
  const db = await openEvidenceDb();
  const key = String(sampleKey);
  const original = await requestResult(db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(key));
  if (!original) return 'REJECTED';
  const prepared = await prepareEnvelope(original.event);
  const validated = validateDeliveryReceipt(original.event, prepared.digest, serverAck, context);
  if (!validated.ok) return 'REJECTED';
  return updateDelivery(key, (current, record) => {
    if (!record || canonicalEnvelope(record.event) !== prepared.canonical) return { outcome: 'REJECTED' };
    return receiptTransition(current, validated, new Date().toISOString());
  });
}

// Local identity holds are NOT fabricated server receipts. Never replace a
// terminal state or an old receipt; original event bytes are untouched.
export async function holdLocalEvidence(sampleKey, reason) {
  if (!['DEVICE_ID_CHANGED_BEFORE_UPLOAD', 'DEVICE_ID_MISMATCH_LOCAL_HOLD'].includes(reason)) return 'REJECTED';
  return updateDelivery(String(sampleKey), (current, record) => {
    if (!record || current?.status !== 'PENDING') return { outcome: 'REJECTED' };
    return { changed: true, outcome: 'LOCAL_HOLD', next: {
      ...current, status: 'QUARANTINED', local_hold_reason: reason,
      updated_at: new Date().toISOString(), server_ack: null,
    } };
  });
}

async function updateDelivery(key, transition) {
  const db = await openEvidenceDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_NAME, DELIVERY_STORE], 'readwrite');
    const store = tx.objectStore(DELIVERY_STORE);
    let outcome = 'REJECTED';
    tx.oncomplete = () => resolve(outcome);
    tx.onerror = () => reject(tx.error || new Error('INDEXED_DB_DELIVERY_UPDATE_FAILED'));
    tx.onabort = () => reject(tx.error || new Error('INDEXED_DB_DELIVERY_UPDATE_ABORTED'));
    const original = tx.objectStore(STORE_NAME).get(key);
    original.onsuccess = () => {
      const lookup = store.get(key);
      lookup.onsuccess = () => {
        try {
          const result = transition(lookup.result, original.result);
          outcome = result.outcome;
          if (result.changed) store.put(result.next);
        } catch (error) {
          reject(error);
          tx.abort();
        }
      };
    };
  });
}

export async function listPendingLocalEvidenceEvents({ limit = 50 } = {}) {
  const db = await openEvidenceDb();
  const max = Math.max(1, Math.min(1000, Number(limit) || 50));
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_NAME, DELIVERY_STORE], 'readonly');
    const events = tx.objectStore(STORE_NAME);
    const deliveries = tx.objectStore(DELIVERY_STORE);
    const records = [];
    tx.oncomplete = () => resolve(records.sort((a, b) => String(a.received_at).localeCompare(String(b.received_at))));
    tx.onerror = () => reject(tx.error || new Error('INDEXED_DB_PENDING_READ_FAILED'));
    const cursor = deliveries.index('status').openCursor('PENDING');
    cursor.onsuccess = () => {
      const current = cursor.result;
      if (!current || records.length >= max) return;
      const lookup = events.get(current.value.sample_key);
      lookup.onsuccess = () => {
        if (lookup.result) records.push(lookup.result);
        current.continue();
      };
      lookup.onerror = () => {
        reject(lookup.error || new Error('INDEXED_DB_PENDING_EVENT_LOOKUP_FAILED'));
        try { tx.abort(); } catch {}
      };
    };
    cursor.onerror = () => {
      reject(cursor.error || new Error('INDEXED_DB_PENDING_CURSOR_FAILED'));
      try { tx.abort(); } catch {}
    };
  });
}

/**
 * Scan the complete pending index and select eligible events, rather than
 * filtering only the first page. Unscoped originals therefore cannot starve
 * later incident-scoped events. The scan never mutates event envelopes.
 */
export async function selectUploadablePendingLocalEvidenceEvents({ deviceId, limit = 100 } = {}) {
  const expectedDeviceId = String(deviceId || '');
  if (!expectedDeviceId) throw new TypeError('deviceId is required');
  const db = await openEvidenceDb();
  const max = Math.max(1, Math.min(1000, Number(limit) || 100));
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_NAME, DELIVERY_STORE], 'readonly');
    const events = tx.objectStore(STORE_NAME);
    const cursor = tx.objectStore(DELIVERY_STORE).index('status').openCursor('PENDING');
    const uploadable = [];
    const identityMismatchKeys = [];
    let scopeHeld = 0;
    tx.oncomplete = () => resolve({ uploadable, scopeHeld, identityMismatchKeys });
    tx.onerror = () => reject(tx.error || new Error('INDEXED_DB_ELIGIBLE_SCAN_FAILED'));
    cursor.onerror = () => {
      reject(cursor.error || new Error('INDEXED_DB_ELIGIBLE_CURSOR_FAILED'));
      try { tx.abort(); } catch {}
    };
    cursor.onsuccess = () => {
      const current = cursor.result;
      if (!current) return;
      const key = current.value.sample_key;
      const lookup = events.get(key);
      lookup.onsuccess = () => {
        const record = lookup.result;
        if (record) {
          const event = record.event || {};
          const eventDeviceId = String(event.source?.device_id || '');
          if (eventDeviceId !== expectedDeviceId) identityMismatchKeys.push(String(key));
          else if (!(typeof event.event_id === 'string' && event.event_id.trim() &&
            typeof event.incident_id === 'string' && event.incident_id.trim())) scopeHeld += 1;
          else if (uploadable.length < max) uploadable.push(record);
        }
        current.continue();
      };
      lookup.onerror = () => {
        reject(lookup.error || new Error('INDEXED_DB_ELIGIBLE_EVENT_LOOKUP_FAILED'));
        try { tx.abort(); } catch {}
      };
    };
  });
}

export async function getLocalEvidenceStatus() {
  const db = await openEvidenceDb();
  const tx = db.transaction([STORE_NAME, DELIVERY_STORE], 'readonly');
  const events = tx.objectStore(STORE_NAME);
  const deliveries = tx.objectStore(DELIVERY_STORE);
  const [count, pending, quarantined, newest, accepted] = await Promise.all([
    requestResult(events.count()),
    requestResult(deliveries.index('status').count('PENDING')),
    requestResult(deliveries.index('status').count('QUARANTINED')),
    requestResult(events.index('received_at').openCursor(null, 'prev')),
    requestResult(deliveries.index('status').getAll('ACKNOWLEDGED')),
  ]);
  const legacyAcknowledged = accepted.filter(item => item.receipt_contract_version !== 1).length;
  return {
    available: true,
    count,
    legacyAcknowledged,
    pending,
    quarantined,
    newestReceivedAt: newest?.value?.received_at || null,
    storage: 'INDEXED_DB_LOCAL_ONLY',
    remoteIngestion: pending ? 'PENDING' : quarantined ? 'QUARANTINED' : legacyAcknowledged ? 'RECEIPT_UNVERIFIED' : count === accepted.length && count > 0 ? 'SYNCED' : count ? 'RECEIPT_UNVERIFIED' : 'NO_PENDING_EVENTS',
  };
}

export async function listLocalEvidenceEvents({ limit = 100 } = {}) {
  const db = await openEvidenceDb();
  const max = Math.max(1, Math.min(1000, Number(limit) || 100));
  const tx = db.transaction([STORE_NAME, DELIVERY_STORE], 'readonly');
  const [records, deliveries] = await Promise.all([
    requestResult(tx.objectStore(STORE_NAME).getAll()),
    requestResult(tx.objectStore(DELIVERY_STORE).getAll()),
  ]);
  const statusByKey = new Map(deliveries.map(item => [item.sample_key, item.status]));
  return records
    .map(record => ({ ...record, deliveryStatus: statusByKey.get(record.sample_key) || 'PENDING' }))
    .sort((a, b) => String(a.received_at).localeCompare(String(b.received_at)))
    .slice(-max);
}
