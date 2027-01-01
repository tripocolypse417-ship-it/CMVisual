import assert from 'node:assert/strict';
import {
  createOwnerBoundary,
  evaluateModelQualification,
  classifyModelOutput,
  wilsonLowerBound95,
  evaluateProviderPhaseOut,
  createPortableEvent,
  REGISTRY_POLICY_V3_1,
} from '../src/lib/universalMindPortableCore.js';

// Owner identity is bound at bootstrap; all other principals default-deny.
const boundary = createOwnerBoundary('owner-subject-001');
assert.equal(boundary.authorize({ id: 'owner-subject-001' }, 'anything').allowed, true);
assert.equal(boundary.authorize({ id: 'collaborator' }, 'read', { id: 'doc-1' }).allowed, false);
assert.equal(boundary.authorize({ id: 'collaborator', grants: [{
  action: 'read', approved: true,
}] }, 'read', {}).reason, 'RESOURCE_SCOPE_REQUIRED');
assert.equal(boundary.authorize({ id: 'collaborator', grants: [{
  action: 'read', resourceId: '', workspaceId: '', approved: true,
}] }, 'read', { id: 'doc-1', workspaceId: 'w1' }).allowed, false);
assert.equal(boundary.authorize({ id: 'collaborator', grants: [{
  action: 'read', resourceId: 'doc-1', workspaceId: 'w1', approved: true,
}] }, 'read', { id: 'doc-1', workspaceId: 'w1' }).allowed, true);
assert.equal(boundary.authorize({ id: 'collaborator', grants: [{
  action: 'read', resourceId: 'doc-1', workspaceId: 'w1', approved: true,
}] }, 'write', { id: 'doc-1', workspaceId: 'w1' }).allowed, false);
assert.equal(boundary.authorize({ id: 'collaborator', grants: [{
  action: 'read', resourceId: 'secret', workspaceId: 'w1', approved: true,
}] }, 'read', { id: 'secret', workspaceId: 'w1', kind: 'provider_secret' }).allowed, false);
assert.equal(boundary.authorize(null, 'read').reason, 'VERIFIED_PRINCIPAL_REQUIRED');
assert.throws(() => createOwnerBoundary(' '), /OWNER_PRINCIPAL_REQUIRED/);

// Provider Registry V3.1 R007 and digest persistence requirement.
assert.equal(REGISTRY_POLICY_V3_1.store_model_digest, true);
assert.equal(evaluateModelQualification({
  expectedModelDigest: 'sha256:old', observedModelDigest: 'sha256:new',
  qualificationStatus: 'QUALIFIED',
}).action, 'REQUIRE_REQUALIFICATION');
assert.equal(evaluateModelQualification({
  expectedModelDigest: 'sha256:same', observedModelDigest: 'sha256:same',
  qualificationStatus: 'QUALIFIED',
}).qualified, true);
assert.equal(evaluateModelQualification({
  expectedModelDigest: 'sha256:same', observedModelDigest: 'sha256:same',
  qualificationStatus: 'PENDING',
}).qualified, false);
assert.equal(evaluateModelQualification({}).status, 'BLOCKED');

// Unqualified output is explicitly draft-only; even qualified output isn't
// automatically operationally eligible.
assert.equal(classifyModelOutput({ qualificationStatus: 'PENDING', output: 'answer' }).status, 'DRAFT_ONLY');
assert.equal(classifyModelOutput({ qualificationStatus: 'PENDING', output: 'answer' }).operationalEligible, false);
assert.equal(classifyModelOutput({ qualificationStatus: 'QUALIFIED', output: 'answer' }).operationalEligible, false);
assert.equal(classifyModelOutput({ qualificationStatus: 'QUALIFIED', output: '' }).status, 'BLOCKED');

// Wilson lower bound, not point estimate, controls eligibility.
assert.throws(() => wilsonLowerBound95(11, 10), /BINOMIAL_COUNTS_INVALID/);
assert.ok(wilsonLowerBound95(100, 100) < 1);
assert.ok(wilsonLowerBound95(1000, 1000) > wilsonLowerBound95(10, 10));
assert.equal(evaluateProviderPhaseOut({ successes: 10, trials: 10, phaseOutThreshold: 0.99 }).eligible, false);
assert.equal(evaluateProviderPhaseOut({ successes: 1000, trials: 1000, phaseOutThreshold: 0.99 }).eligible, true);
assert.equal(evaluateProviderPhaseOut({ successes: 10, trials: 10, phaseOutThreshold: 1.1 }).status, 'BLOCKED');

// Event envelopes normalize timestamps, detach caller references, and deep-freeze data.
const sourcePayload = { title: 'Portable core', nested: { tags: ['immutable'] } };
const sourceRefs = ['source-1'];
const event = createPortableEvent({
  eventId: ' evt-001 ', eventType: ' task.created ', actorPrincipalId: 'owner-subject-001',
  occurredAt: '2026-12-31T12:00:00Z', aggregateType: 'task', aggregateId: 'task-001',
  payload: sourcePayload, evidenceRefs: sourceRefs,
});
assert.equal(event.protocol, 'universal-mind-portable-core-v1');
assert.equal(event.eventId, 'evt-001');
assert.equal(event.previousEventId, null);
assert.ok(Object.isFrozen(event));
assert.ok(Object.isFrozen(event.payload));
assert.ok(Object.isFrozen(event.payload.nested));
assert.ok(Object.isFrozen(event.payload.nested.tags));
sourcePayload.nested.tags.push('mutated-after-create');
sourcePayload.title = 'changed';
sourceRefs.push('source-2');
assert.deepEqual(event.payload.nested.tags, ['immutable']);
assert.equal(event.payload.title, 'Portable core');
assert.deepEqual(event.evidenceRefs, ['source-1']);
assert.throws(() => { event.payload.nested.tags.push('mutation'); }, TypeError);
assert.throws(() => createPortableEvent({}), /EVENT_EVENTID_REQUIRED/);
assert.throws(() => createPortableEvent({
  eventId: 'e', eventType: 'x', actorPrincipalId: 'a', occurredAt: 'bad',
  aggregateType: 'task', aggregateId: 't',
}), /EVENT_TIMESTAMP_INVALID/);
assert.throws(() => createPortableEvent({
  eventId: 'e', eventType: 'x', actorPrincipalId: 'a', occurredAt: '2026-12-31T12:00:00Z',
  aggregateType: 'task', aggregateId: 't', payload: { nested: Number.POSITIVE_INFINITY },
}), /EVENT_PAYLOAD\.NESTED_NUMBER_INVALID/);
const cyclicPayload = {};
cyclicPayload.self = cyclicPayload;
assert.throws(() => createPortableEvent({
  eventId: 'e', eventType: 'x', actorPrincipalId: 'a', occurredAt: '2026-12-31T12:00:00Z',
  aggregateType: 'task', aggregateId: 't', payload: cyclicPayload,
}), /EVENT_PAYLOAD\.SELF_CYCLE_INVALID/);
assert.throws(() => createPortableEvent({
  eventId: 'e', eventType: 'x', actorPrincipalId: 'a', occurredAt: '2026-12-31T12:00:00Z',
  aggregateType: 'task', aggregateId: 't', evidenceRefs: ['source-1', 'source-1'],
}), /EVENT_EVIDENCE_REFS_DUPLICATE/);
assert.throws(() => createPortableEvent({
  eventId: 'e', eventType: 'x', actorPrincipalId: 'a', occurredAt: '2026-12-31T12:00:00Z',
  aggregateType: 'task', aggregateId: 't', payload: Object.defineProperty({}, 'secret', {
    enumerable: true, get() { throw new Error('getter must not execute'); },
  }),
}), /EVENT_PAYLOAD_ACCESSOR_INVALID/);
const accessorArray = [];
Object.defineProperty(accessorArray, '0', {
  enumerable: true, get() { throw new Error('array getter must not execute'); },
});
accessorArray.length = 1;
assert.throws(() => createPortableEvent({
  eventId: 'e', eventType: 'x', actorPrincipalId: 'a', occurredAt: '2026-12-31T12:00:00Z',
  aggregateType: 'task', aggregateId: 't', payload: { values: accessorArray },
}), /EVENT_PAYLOAD\.VALUES_ARRAY_ITEM_INVALID/);
const sparseArray = [];
sparseArray.length = 1;
assert.throws(() => createPortableEvent({
  eventId: 'e', eventType: 'x', actorPrincipalId: 'a', occurredAt: '2026-12-31T12:00:00Z',
  aggregateType: 'task', aggregateId: 't', payload: { values: sparseArray },
}), /EVENT_PAYLOAD\.VALUES_ARRAY_ITEM_INVALID/);

console.log('Universal Mind portable policy core tests: PASS');
