import { createHash } from 'node:crypto';
import { createPortableEvent } from '../lib/universalMindPortableCore.js';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonEmpty = value => typeof value === 'string' && value.trim().length > 0;
const canonical = value => {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
};
const hash = value => createHash('sha256').update(value, 'utf8').digest('hex');
const digest = value => hash(canonical(value));
const jsonObject = value => {
  let serialized;
  try { serialized = JSON.stringify(value); } catch { throw new TypeError('JSON_SERIALIZABLE_RECORD_REQUIRED'); }
  if (typeof serialized !== 'string') throw new TypeError('JSON_SERIALIZABLE_RECORD_REQUIRED');
  const normalized = JSON.parse(serialized);
  if (!object(normalized)) throw new TypeError('JSON_OBJECT_RECORD_REQUIRED');
  return { serialized, normalized };
}

function requirePool(pool) {
  if (typeof pool?.connect !== 'function' || typeof pool?.query !== 'function') {
    throw new TypeError('POSTGRES_POOL_REQUIRED');
  }
}
async function transaction(pool, work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const value = await work(client);
    await client.query('COMMIT');
    return value;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch {}
    throw error;
  } finally { client.release(); }
}
function verifyEventRows(rows) {
  let previousHash = null;
  let checked = 0;
  for (const row of rows) {
    let event;
    let expected;
    try {
      event = createPortableEvent(row.event_json);
      expected = hash((previousHash ?? 'GENESIS') + '\n' + canonical(event));
    } catch {
      return Object.freeze({ valid: false, checked, failedSequence: Number(row.sequence), reason: 'EVENT_RECORD_INVALID' });
    }
    if (row.previous_hash !== previousHash || row.event_hash !== expected || row.event_id !== event.eventId) {
      return Object.freeze({ valid: false, checked, failedSequence: Number(row.sequence), reason: 'EVENT_HASH_CHAIN_MISMATCH' });
    }
    previousHash = row.event_hash;
    checked += 1;
  }
  return Object.freeze({ valid: true, checked, tailHash: previousHash });
}


export function createPostgresEventStore(pool) {
  requirePool(pool);
  return Object.freeze({
    async append(input) {
      const event = createPortableEvent(input);
      return transaction(pool, async client => {
        await client.query('SELECT pg_advisory_xact_lock($1)', [74190217]);
        const journal = await client.query('SELECT sequence,event_id,previous_hash,event_hash,event_json FROM universal_mind_events ORDER BY sequence ASC');
        if (!verifyEventRows(journal.rows).valid) throw new Error('EVENT_JOURNAL_INTEGRITY_FAILED');
        const prior = await client.query('SELECT sequence, event_json FROM universal_mind_events WHERE event_id = $1', [event.eventId]);
        if (prior.rows.length) {
          if (canonical(prior.rows[0].event_json) !== canonical(event)) throw new Error('EVENT_IDEMPOTENCY_CONFLICT');
          return Object.freeze({ sequence: Number(prior.rows[0].sequence), eventId: event.eventId, duplicate: true });
        }
        const tail = await client.query('SELECT event_hash FROM universal_mind_events ORDER BY sequence DESC LIMIT 1');
        const previousHash = tail.rows[0]?.event_hash ?? null;
        const eventHash = hash((previousHash ?? 'GENESIS') + '\n' + canonical(event));
        const inserted = await client.query(
          'INSERT INTO universal_mind_events (event_id, previous_hash, event_hash, event_json) VALUES ($1,$2,$3,$4::jsonb) RETURNING sequence',
          [event.eventId, previousHash, eventHash, JSON.stringify(event)],
        );
        return Object.freeze({ sequence: Number(inserted.rows[0].sequence), eventId: event.eventId, duplicate: false });
      });
    },
    async verify() {
      const result = await pool.query('SELECT sequence,event_id,previous_hash,event_hash,event_json FROM universal_mind_events ORDER BY sequence ASC');
      return verifyEventRows(result.rows);
    },
  });
}

export function createPostgresCollectiveMemory(pool) {
  requirePool(pool);
  return Object.freeze({
    async remember(record) {
      if (!object(record) || !nonEmpty(record.memoryId) || !nonEmpty(record.goalId) || !nonEmpty(record.attemptId)) {
        throw new TypeError('COLLECTIVE_MEMORY_RECORD_INVALID');
      }
      const encoded = jsonObject(record);
      const recordHash = digest(encoded.normalized);
      return transaction(pool, async client => {
        const inserted = await client.query(
          'INSERT INTO universal_mind_memories (memory_id,goal_id,attempt_id,record_sha256,record_json) VALUES ($1,$2,$3,$4,$5::jsonb) ON CONFLICT DO NOTHING RETURNING memory_id',
          [record.memoryId, record.goalId, record.attemptId, recordHash, encoded.serialized],
        );
        if (inserted.rows.length) return Object.freeze({ memoryId: record.memoryId, duplicate: false });

        // A conflicting insert waits for the winning transaction. Under READ COMMITTED,
        // this subsequent statement sees the committed row and resolves either unique key.
        const prior = await client.query(
          'SELECT memory_id,record_sha256 FROM universal_mind_memories WHERE memory_id = $1 OR (goal_id = $2 AND attempt_id = $3) LIMIT 1',
          [record.memoryId, record.goalId, record.attemptId],
        );
        if (prior.rows.length === 1 &&
            prior.rows[0].memory_id === record.memoryId &&
            prior.rows[0].record_sha256 === recordHash) {
          return Object.freeze({ memoryId: record.memoryId, duplicate: true });
        }
        throw new Error('MEMORY_IDEMPOTENCY_CONFLICT');
      });
    },
    async get(memoryId) {
      if (!nonEmpty(memoryId)) throw new TypeError('MEMORY_ID_REQUIRED');
      const result = await pool.query('SELECT record_json,record_sha256 FROM universal_mind_memories WHERE memory_id = $1', [memoryId]);
      if (!result.rows.length) return null;
      if (digest(result.rows[0].record_json) !== result.rows[0].record_sha256) throw new Error('MEMORY_INTEGRITY_FAILED');
      return Object.freeze(result.rows[0].record_json);
    },
  });
}

export function createPostgresCheckpointStore(pool) {
  requirePool(pool);
  return Object.freeze({
    async save(row) {
      if (!object(row) || !nonEmpty(row.checkpointId) || !nonEmpty(row.goalId) || !nonEmpty(row.attemptId) || !nonEmpty(row.stage) || !nonEmpty(row.adapterId) || row.state !== 'INCOMPLETE') {
        throw new TypeError('CHECKPOINT_INVALID_OR_INITIAL_STATE_REQUIRED');
      }
      await pool.query(
        'INSERT INTO universal_mind_checkpoints (checkpoint_id,goal_id,attempt_id,stage,adapter_id,state,checkpoint_json) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)',
        [row.checkpointId,row.goalId,row.attemptId,row.stage,row.adapterId,row.state,JSON.stringify(row)],
      );
      return Object.freeze({ checkpointId: row.checkpointId, state: 'INCOMPLETE' });
    },
    async listIncomplete() {
      const result = await pool.query("SELECT checkpoint_json FROM universal_mind_checkpoints WHERE state = 'INCOMPLETE' ORDER BY created_at ASC");
      return result.rows.map(row => row.checkpoint_json);
    },
    async complete(id, result) {
      if (!nonEmpty(id) || !object(result)) throw new TypeError('CHECKPOINT_COMPLETION_INVALID');
      const updated = await pool.query(
        "UPDATE universal_mind_checkpoints SET state='COMPLETE',result_json=$2::jsonb,completed_at=now() WHERE checkpoint_id=$1 AND state='INCOMPLETE'",
        [id,JSON.stringify(result)],
      );
      if (updated.rowCount !== 1) throw new Error('CHECKPOINT_NOT_FOUND_OR_ALREADY_COMPLETED');
      return Object.freeze({ checkpointId: id, state: 'COMPLETE' });
    },
  });
}

export function createPostgresUniversalMindPersistence(pool) {
  requirePool(pool);
  return Object.freeze({
    events: createPostgresEventStore(pool),
    memory: createPostgresCollectiveMemory(pool),
    checkpoints: createPostgresCheckpointStore(pool),
  });
}
