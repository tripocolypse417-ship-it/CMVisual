import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { createPostgresUniversalMindPersistence } from '../src/server/universalMindPostgresPersistence.js';

const connectionString = process.env.DATABASE_URL;
assert.ok(connectionString, 'DATABASE_URL is required');
let pool = new Pool({ connectionString, max: 8 });
try {
  const migration = await readFile(new URL('../migrations/20270102_universal_mind_persistence.sql', import.meta.url), 'utf8');
  await pool.query(migration);
  await pool.query('TRUNCATE universal_mind_events, universal_mind_memories, universal_mind_checkpoints RESTART IDENTITY');
  const { events, memory, checkpoints } = createPostgresUniversalMindPersistence(pool);

  const mem = { memoryId: 'integration-memory-1', goalId: 'integration-goal-1', attemptId: 'integration-attempt-1', result: { status: 'PASS' } };
  const concurrent = await Promise.all(Array.from({ length: 8 }, () => memory.remember(mem)));
  assert.equal(concurrent.filter(x => !x.duplicate).length, 1, 'exactly one concurrent writer must insert');
  assert.equal(concurrent.filter(x => x.duplicate).length, 7, 'other identical writers must be idempotent duplicates');
  assert.deepEqual(await memory.get(mem.memoryId), mem);
  await assert.rejects(() => memory.remember({ ...mem, result: { status: 'FAIL' } }), /MEMORY_IDEMPOTENCY_CONFLICT/);
  await assert.rejects(() => memory.remember({ ...mem, memoryId: 'integration-memory-other' }), /MEMORY_IDEMPOTENCY_CONFLICT/);

  const identityRace = await Promise.allSettled(Array.from({ length: 8 }, (_, i) =>
    memory.remember({ ...mem, memoryId: `integration-memory-race-${i}`, goalId: 'integration-race-goal', attemptId: 'integration-race-attempt' })));
  assert.equal(identityRace.filter(x => x.status === 'fulfilled').length, 1, 'goal/attempt uniqueness must admit one writer');
  assert.equal(identityRace.filter(x => x.status === 'rejected').length, 7, 'goal/attempt identity collisions must fail closed');

  const makeEvent = (n) => ({
    eventId: `integration-goal:attempt:evt-${n}`, eventType: 'goal.execution_assessed',
    actorPrincipalId: 'integration-owner', occurredAt: '2027-01-02T00:00:00.000Z',
    aggregateType: 'goal', aggregateId: 'integration-goal',
    payload: { index: n, operationalEligible: false }, evidenceRefs: [],
  });
  const appended = await Promise.all(Array.from({ length: 12 }, (_, i) => events.append(makeEvent(i))));
  assert.equal(appended.filter(x => !x.duplicate).length, 12);
  assert.equal((await events.verify()).valid, true);
  assert.equal((await events.verify()).checked, 12);
  const duplicateRace = await Promise.all([events.append(makeEvent(0)), events.append(makeEvent(0))]);
  assert.equal(duplicateRace.filter(x => x.duplicate).length, 2, 'concurrent duplicate event appends must both resolve idempotently');

  const cp = { checkpointId: 'integration-checkpoint', goalId: 'integration-checkpoint-goal', attemptId: 'integration-checkpoint-attempt', stage: 'EXECUTION_READY', adapterId: 'integration-adapter', state: 'INCOMPLETE' };
  await checkpoints.save(cp);
  assert.equal((await checkpoints.listIncomplete()).length, 1);
  await checkpoints.complete(cp.checkpointId, { status: 'verified' });
  assert.equal((await checkpoints.listIncomplete()).length, 0);
  await assert.rejects(() => checkpoints.complete(cp.checkpointId, {}), /CHECKPOINT_NOT_FOUND_OR_ALREADY_COMPLETED/);

  // Close every original client and prove durable state survives a fresh pool.
  await pool.end();
  pool = new Pool({ connectionString, max: 4 });
  const restarted = createPostgresUniversalMindPersistence(pool);
  assert.deepEqual(await restarted.memory.get(mem.memoryId), mem);
  assert.equal((await restarted.events.verify()).valid, true);
  assert.equal((await restarted.events.verify()).checked, 12);
  assert.equal((await restarted.checkpoints.listIncomplete()).length, 0);

  // Tamper through an independent connection and verify append fails closed.
  await pool.query("UPDATE universal_mind_events SET event_hash = repeat('0',64) WHERE sequence = 1");
  assert.equal((await restarted.events.verify()).valid, false);
  await assert.rejects(() => restarted.events.append(makeEvent(99)), /EVENT_JOURNAL_INTEGRITY_FAILED/);
  console.log('Universal Mind PostgreSQL REAL integration tests: PASS');
} finally {
  await pool.end();
}
