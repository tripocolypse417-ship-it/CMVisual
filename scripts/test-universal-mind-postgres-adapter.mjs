import assert from 'node:assert/strict';
import {
  createPostgresUniversalMindPersistence,
} from '../src/server/universalMindPostgresPersistence.js';

function fakePool() {
  const state = { events: [], memories: [], checkpoints: [], sequence: 0 };
  async function query(sql, params = []) {
    if (sql.startsWith('BEGIN') || sql.startsWith('COMMIT') || sql.startsWith('ROLLBACK') ||
        sql.startsWith('SELECT pg_advisory_xact_lock')) return { rows: [], rowCount: 0 };
    if (sql.includes('FROM universal_mind_events WHERE event_id')) {
      return { rows: state.events.filter(x => x.event_id === params[0]).map(x => ({ sequence: x.sequence, event_json: x.event_json })), rowCount: 1 };
    }
    if (sql.includes('SELECT event_hash FROM universal_mind_events')) {
      const last = [...state.events].sort((a,b) => b.sequence-a.sequence)[0];
      return { rows: last ? [{ event_hash: last.event_hash }] : [], rowCount: last ? 1 : 0 };
    }
    if (sql.startsWith('INSERT INTO universal_mind_events')) {
      const row = { sequence: ++state.sequence, event_id: params[0], previous_hash: params[1], event_hash: params[2], event_json: JSON.parse(params[3]) };
      state.events.push(row);
      return { rows: [{ sequence: row.sequence }], rowCount: 1 };
    }
    if (sql.includes('FROM universal_mind_events ORDER BY sequence ASC')) {
      return { rows: [...state.events].sort((a,b) => a.sequence-b.sequence), rowCount: state.events.length };
    }
    if (sql.includes('FROM universal_mind_memories WHERE memory_id')) {
      const rows = state.memories.filter(x => x.memory_id === params[0] || (x.goal_id === params[1] && x.attempt_id === params[2]));
      return { rows: rows.slice(0, 1).map(x => ({ memory_id: x.memory_id, record_sha256: x.record_sha256, record_json: x.record_json })), rowCount: Math.min(rows.length, 1) };
    }
    if (sql.startsWith('INSERT INTO universal_mind_memories')) {
      const conflict = state.memories.some(x => x.memory_id === params[0] || (x.goal_id === params[1] && x.attempt_id === params[2]));
      if (conflict) return { rows: [], rowCount: 0 };
      state.memories.push({ memory_id: params[0], goal_id: params[1], attempt_id: params[2], record_sha256: params[3], record_json: JSON.parse(params[4]) });
      return { rows: [{ memory_id: params[0] }], rowCount: 1 };
    }
    if (sql.startsWith('INSERT INTO universal_mind_checkpoints')) {
      state.checkpoints.push({ checkpoint_id: params[0], goal_id: params[1], attempt_id: params[2], stage: params[3], adapter_id: params[4], state: params[5], checkpoint_json: JSON.parse(params[6]), result_json: null, completed_at: null });
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes('FROM universal_mind_checkpoints WHERE state')) {
      return { rows: state.checkpoints.filter(x => x.state === 'INCOMPLETE').map(x => ({ checkpoint_json: x.checkpoint_json })), rowCount: 1 };
    }
    if (sql.startsWith('UPDATE universal_mind_checkpoints')) {
      const row = state.checkpoints.find(x => x.checkpoint_id === params[0] && x.state === 'INCOMPLETE');
      if (!row) return { rows: [], rowCount: 0 };
      row.state = 'COMPLETE'; row.result_json = JSON.parse(params[1]); row.completed_at = '2027-01-02T00:00:00.000Z';
      return { rows: [], rowCount: 1 };
    }
    throw new Error('UNHANDLED_FAKE_SQL: ' + sql);
  }
  return {
    state,
    query,
    async connect() { return { query, release() {} }; },
  };
}

const pool = fakePool();
const { events, memory, checkpoints } = createPostgresUniversalMindPersistence(pool);
const event = {
  eventId: 'goal-a:attempt-a:assessed', eventType: 'goal.execution_assessed',
  actorPrincipalId: 'owner-1', occurredAt: '2027-01-02T00:00:00.000Z',
  aggregateType: 'goal', aggregateId: 'goal-a',
  payload: { verificationStatus: 'PASS', operationalEligible: false },
  evidenceRefs: ['evidence-a'],
};
const first = await events.append(event);
assert.equal(first.sequence, 1);
assert.equal(first.duplicate, false);
const duplicate = await events.append(event);
assert.equal(duplicate.duplicate, true);
await assert.rejects(() => events.append({ ...event, payload: { verificationStatus: 'FAIL' } }), /EVENT_IDEMPOTENCY_CONFLICT/);
assert.equal((await events.verify()).valid, true);
assert.equal((await events.verify()).checked, 1);

const memoryRecord = { memoryId: 'goal-a:attempt-a:verification', goalId: 'goal-a', attemptId: 'attempt-a', verification: { status: 'PASS' } };
assert.equal((await memory.remember(memoryRecord)).duplicate, false);
assert.equal((await memory.remember(memoryRecord)).duplicate, true);
assert.deepEqual(await memory.get(memoryRecord.memoryId), memoryRecord);
await assert.rejects(() => memory.remember({ ...memoryRecord, verification: { status: 'FAIL' } }), /MEMORY_IDEMPOTENCY_CONFLICT/);
const collidingAttempt = { memoryId: 'different-memory-id', goalId: memoryRecord.goalId, attemptId: memoryRecord.attemptId, verification: { status: 'PASS' } };
await assert.rejects(() => memory.remember(collidingAttempt), /MEMORY_IDEMPOTENCY_CONFLICT/);
const collidingId = { memoryId: memoryRecord.memoryId, goalId: 'different-goal', attemptId: 'different-attempt', verification: { status: 'PASS' } };
await assert.rejects(() => memory.remember(collidingId), /MEMORY_IDEMPOTENCY_CONFLICT/);
const jsonNormalizedRecord = { memoryId: 'goal-b:attempt-b:verification', goalId: 'goal-b', attemptId: 'attempt-b', optional: undefined, verification: { status: 'PASS' } };
await memory.remember(jsonNormalizedRecord);
assert.deepEqual(await memory.get(jsonNormalizedRecord.memoryId), { memoryId: 'goal-b:attempt-b:verification', goalId: 'goal-b', attemptId: 'attempt-b', verification: { status: 'PASS' } });
const storedMemory = pool.state.memories.find(x => x.memory_id === jsonNormalizedRecord.memoryId);
storedMemory.record_json.verification.status = 'FAIL';
await assert.rejects(() => memory.get(jsonNormalizedRecord.memoryId), /MEMORY_INTEGRITY_FAILED/);

const checkpoint = { checkpointId: 'goal-a:attempt-a:execution', goalId: 'goal-a', attemptId: 'attempt-a', stage: 'EXECUTION_READY', adapterId: 'test-adapter', state: 'INCOMPLETE' };
await assert.rejects(() => checkpoints.save({ ...checkpoint, state: 'COMPLETE' }), /CHECKPOINT_INVALID_OR_INITIAL_STATE_REQUIRED/);
await checkpoints.save(checkpoint);
assert.equal((await checkpoints.listIncomplete()).length, 1);
await assert.rejects(() => checkpoints.complete(checkpoint.checkpointId, null), /CHECKPOINT_COMPLETION_INVALID/);
await checkpoints.complete(checkpoint.checkpointId, { verificationStatus: 'PASS' });
assert.equal((await checkpoints.listIncomplete()).length, 0);
await assert.rejects(() => checkpoints.complete(checkpoint.checkpointId, {}), /CHECKPOINT_NOT_FOUND_OR_ALREADY_COMPLETED/);
await assert.rejects(() => checkpoints.complete('', {}), /CHECKPOINT_COMPLETION_INVALID/);

pool.state.events[0].event_hash = '0'.repeat(64);
const corrupted = await events.verify();
assert.equal(corrupted.valid, false);
assert.equal(corrupted.reason, 'EVENT_HASH_CHAIN_MISMATCH');
await assert.rejects(() => events.append({
  eventId: 'goal-c:attempt-c:assessed', eventType: 'goal.execution_assessed',
  actorPrincipalId: 'owner-1', occurredAt: '2027-01-02T00:00:00.000Z',
  aggregateType: 'goal', aggregateId: 'goal-c',
  payload: { verificationStatus: 'PASS', operationalEligible: false },
}), /EVENT_JOURNAL_INTEGRITY_FAILED/);
pool.state.events[0].event_json = { eventId: 'broken' };
const malformed = await events.verify();
assert.equal(malformed.valid, false);
assert.equal(malformed.reason, 'EVENT_RECORD_INVALID');
assert.throws(() => createPostgresUniversalMindPersistence({}), /POSTGRES_POOL_REQUIRED/);
console.log('Universal Mind PostgreSQL adapter contract tests: PASS');
