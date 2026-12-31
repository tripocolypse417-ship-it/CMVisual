import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import {
  createUniversalMindEventJournal,
  createInMemoryEventAdapter,
} from '../src/lib/universalMindEventJournal.js';

const event = (eventId, title) => ({
  eventId, eventType: 'task.created', actorPrincipalId: 'owner-1',
  occurredAt: '2026-12-31T12:00:00Z', aggregateType: 'task', aggregateId: eventId,
  payload: { title }, evidenceRefs: ['source-1'],
});

const adapter = createInMemoryEventAdapter();
const journal = createUniversalMindEventJournal({ adapter, cryptoProvider: webcrypto });
const first = await journal.append(event('evt-1', 'first'));
const second = await journal.append(event('evt-2', 'second'));
assert.equal(first.sequence, 1);
assert.equal(second.sequence, 2);
assert.equal(second.previousHash, first.eventHash);
assert.equal((await journal.verify()).valid, true);
await assert.rejects(() => journal.append(event('evt-1', 'duplicate')), /EVENT_ID_ALREADY_EXISTS/);

// Independent journal instances race through the adapter's atomic compare-and-append.
const raceAdapter = createInMemoryEventAdapter();
const journals = Array.from({ length: 8 }, () => createUniversalMindEventJournal({
  adapter: raceAdapter, cryptoProvider: webcrypto, maxRetries: 20,
}));
const raceResults = await Promise.all(journals.map((instance, index) =>
  instance.append(event(`race-${index}`, `race ${index}`))
));
assert.equal(new Set(raceResults.map(record => record.sequence)).size, 8);
assert.equal((await journals[0].verify()).checked, 8);
assert.equal((await journals[0].verify()).valid, true);

// Any mutation to a prior event invalidates that event's digest and all later links.
const tamperAdapter = createInMemoryEventAdapter();
const tamperJournal = createUniversalMindEventJournal({ adapter: tamperAdapter, cryptoProvider: webcrypto });
await tamperJournal.append(event('tamper-1', 'original'));
await tamperJournal.append(event('tamper-2', 'later'));
const records = await tamperJournal.list();
records[0].event.payload.title = 'silently changed';
await tamperAdapter.unsafeReplaceForTest(1, records[0]);
const tamperResult = await tamperJournal.verify();
assert.equal(tamperResult.valid, false);
assert.equal(tamperResult.failedSequence, 1);
assert.equal(tamperResult.reason, 'EVENT_HASH_MISMATCH');

// Adapter/head divergence must not be mistaken for a valid empty or complete chain.
const corruptHeadAdapter = createInMemoryEventAdapter();
const corruptHeadJournal = createUniversalMindEventJournal({ adapter: corruptHeadAdapter, cryptoProvider: webcrypto });
await corruptHeadJournal.append(event('head-1', 'head'));
await corruptHeadAdapter.unsafeReplaceForTest(1, { sequence: 1, eventHash: '0'.repeat(64) });
assert.equal((await corruptHeadJournal.verify()).valid, false);

console.log('Universal Mind event journal tests: PASS');
