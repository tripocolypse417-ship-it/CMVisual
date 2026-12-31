import { createPortableEvent } from './universalMindPortableCore.js';

export const EVENT_JOURNAL_PROTOCOL = 'universal-mind-event-journal-v1';
export const EVENT_JOURNAL_GENESIS = 'GENESIS';

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function canonicalJson(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (!isRecord(value)) throw new TypeError('CANONICAL_JSON_VALUE_INVALID');
  const keys = Object.keys(value).sort();
  return `{${keys.map(key => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
}

function bytesToHex(bytes) {
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function sha256(value, cryptoProvider) {
  if (!cryptoProvider?.subtle || typeof TextEncoder === 'undefined') {
    throw new Error('WEBCRYPTO_SHA256_UNAVAILABLE');
  }
  const digest = await cryptoProvider.subtle.digest('SHA-256', new TextEncoder().encode(canonicalJson(value)));
  return bytesToHex(digest);
}

function validateAdapter(adapter) {
  for (const method of ['getHead', 'listEvents', 'appendIfHead']) {
    if (typeof adapter?.[method] !== 'function') throw new TypeError(`EVENT_ADAPTER_${method.toUpperCase()}_REQUIRED`);
  }
}

/**
 * Append-only hash-chained journal over an atomic compare-and-append adapter.
 * The adapter MUST make head comparison, duplicate-ID rejection, and append
 * one atomic operation. A database adapter must enforce this transactionally.
 */
export function createUniversalMindEventJournal({ adapter, cryptoProvider = globalThis.crypto, maxRetries = 5 } = {}) {
  validateAdapter(adapter);
  if (!Number.isInteger(maxRetries) || maxRetries < 1 || maxRetries > 20) {
    throw new RangeError('EVENT_JOURNAL_MAX_RETRIES_INVALID');
  }

  async function append(input) {
    const event = createPortableEvent(input);
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      const [head, existing] = await Promise.all([adapter.getHead(), adapter.listEvents()]);
      if (existing.some(record => record.event?.eventId === event.eventId)) {
        throw new Error('EVENT_ID_ALREADY_EXISTS');
      }
      const sequence = (head?.sequence ?? 0) + 1;
      const previousHash = head?.eventHash ?? EVENT_JOURNAL_GENESIS;
      const hashMaterial = {
        protocol: EVENT_JOURNAL_PROTOCOL,
        sequence,
        previousHash,
        event,
      };
      const record = Object.freeze({
        protocol: EVENT_JOURNAL_PROTOCOL,
        sequence,
        previousHash,
        event,
        eventHash: await sha256(hashMaterial, cryptoProvider),
      });
      const committed = await adapter.appendIfHead({
        expectedSequence: head?.sequence ?? 0,
        expectedHash: head?.eventHash ?? EVENT_JOURNAL_GENESIS,
        record,
      });
      if (committed === true) return record;
    }
    throw new Error('EVENT_JOURNAL_CONCURRENT_WRITE_RETRY_EXHAUSTED');
  }

  async function verify() {
    const records = await adapter.listEvents();
    let previousHash = EVENT_JOURNAL_GENESIS;
    for (let index = 0; index < records.length; index++) {
      const record = records[index];
      const expectedSequence = index + 1;
      if (!isRecord(record) || record.protocol !== EVENT_JOURNAL_PROTOCOL ||
          record.sequence !== expectedSequence || record.previousHash !== previousHash ||
          !isRecord(record.event) || !/^[a-f0-9]{64}$/.test(record.eventHash ?? '')) {
        return Object.freeze({ valid: false, checked: index, failedSequence: expectedSequence, reason: 'CHAIN_STRUCTURE_INVALID' });
      }
      let normalized;
      try { normalized = createPortableEvent(record.event); }
      catch { return Object.freeze({ valid: false, checked: index, failedSequence: expectedSequence, reason: 'EVENT_ENVELOPE_INVALID' }); }
      const expectedHash = await sha256({
        protocol: EVENT_JOURNAL_PROTOCOL,
        sequence: expectedSequence,
        previousHash,
        event: normalized,
      }, cryptoProvider);
      if (expectedHash !== record.eventHash) {
        return Object.freeze({ valid: false, checked: index, failedSequence: expectedSequence, reason: 'EVENT_HASH_MISMATCH' });
      }
      previousHash = record.eventHash;
    }
    const head = await adapter.getHead();
    const headMatches = records.length === 0
      ? head == null
      : head?.sequence === records.length && head?.eventHash === previousHash;
    if (!headMatches) {
      return Object.freeze({ valid: false, checked: records.length, failedSequence: null, reason: 'JOURNAL_HEAD_MISMATCH' });
    }
    return Object.freeze({ valid: true, checked: records.length, headHash: previousHash, reason: 'CHAIN_VERIFIED' });
  }

  return Object.freeze({ append, verify, list: () => adapter.listEvents() });
}

/**
 * Deterministic in-memory adapter for tests and examples only.
 * It is NOT durable and is NOT a production persistence adapter.
 */
export function createInMemoryEventAdapter(seed = []) {
  let records = seed.map(record => structuredClone(record));
  return Object.freeze({
    async getHead() {
      if (!records.length) return null;
      const last = records[records.length - 1];
      return { sequence: last.sequence, eventHash: last.eventHash };
    },
    async listEvents() {
      return records.map(record => structuredClone(record));
    },
    async appendIfHead({ expectedSequence, expectedHash, record }) {
      const last = records[records.length - 1];
      const sequence = last?.sequence ?? 0;
      const hash = last?.eventHash ?? EVENT_JOURNAL_GENESIS;
      if (sequence !== expectedSequence || hash !== expectedHash) return false;
      if (records.some(item => item.event?.eventId === record.event.eventId)) {
        throw new Error('EVENT_ID_ALREADY_EXISTS');
      }
      records.push(structuredClone(record));
      return true;
    },
    // Explicit test-only mutation hook for tamper-detection tests.
    async unsafeReplaceForTest(sequence, replacement) {
      if (!Number.isInteger(sequence) || sequence < 1 || sequence > records.length) {
        throw new RangeError('TEST_SEQUENCE_INVALID');
      }
      records[sequence - 1] = structuredClone(replacement);
    },
  });
}
