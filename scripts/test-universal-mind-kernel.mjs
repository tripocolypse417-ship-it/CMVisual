import assert from 'node:assert/strict';
import {
  createUniversalMindKernel,
  createInMemoryCheckpointStore,
} from '../src/lib/universalMindKernel.js';
import { createOwnerBoundary } from '../src/lib/universalMindPortableCore.js';

const ownerBoundary = createOwnerBoundary('owner-1');
const events = [];
const memories = [];
let executions = 0;
let verificationCalls = 0;
let journalValid = true;
const checkpoints = createInMemoryCheckpointStore();
const kernel = createUniversalMindKernel({
  authorize: async ({ actorPrincipalId, action, resource }) =>
    actorPrincipalId === 'owner-1' && action === 'execute_goal' && resource.id === 'goal-1',
  policy: { evaluate: async () => ({ status: 'PASS', dispatchAuthorized: true, planId: 'plan-1' }) },
  capabilities: { select: async () => ({ status: 'PASS', adapterId: 'adapter-1' }) },
  executor: { execute: async () => { executions += 1; return { output: 'draft answer' }; } },
  verification: { verify: async () => {
    verificationCalls += 1;
    return { status: 'PASS', verifierId: 'independent-checker-1', method: 'rule-and-evidence-cross-check', evidenceRefs: ['evidence-1'] };
  } },
  events: {
    append: async event => { events.push(event); return { sequence: events.length }; },
    verify: async () => ({ valid: journalValid, checked: events.length }),
  },
  memory: { remember: async record => { memories.push(record); } },
  checkpoints,
});
const result = await kernel.run({
  goalId: 'goal-1', attemptId: 'attempt-1', objective: 'Test complete orchestration',
  actorPrincipalId: 'owner-1', workspaceId: 'workspace-1',
  requiredCapabilities: ['reasoning'], dataClass: 'project', riskLevel: 'moderate',
});
assert.equal(result.status, 'PASS');
assert.equal(result.proposalStatus, 'PROPOSED');
assert.equal(result.operationalEligible, false);
assert.equal(executions, 1);
assert.equal(verificationCalls, 1);
assert.equal(events.length, 1);
assert.equal(memories.length, 1);
assert.equal(memories[0].verification.status, 'PASS');
assert.equal(ownerBoundary.authorize({ id: 'owner-1' }, 'execute_goal', { id: 'goal-1', workspaceId: 'workspace-1' }).allowed, true);
const boundaryKernel = createUniversalMindKernel({
  authorize: async ({ actorPrincipalId, action, resource }) => ownerBoundary.authorize({ id: actorPrincipalId }, action, resource),
  policy: { evaluate: async () => ({ status: 'PASS', dispatchAuthorized: true }) },
  capabilities: { select: async () => ({ status: 'PASS', adapterId: 'adapter-1' }) },
  executor: { execute: async () => ({ output: 'boundary-authorized proposal' }) },
  verification: { verify: async () => ({ status: 'PASS', verifierId: 'independent-checker', method: 'fixture' }) },
  events: { append: async () => ({ sequence: 1 }), verify: async () => ({ valid: true }) },
  memory: { remember: async () => {} },
  checkpoints: createInMemoryCheckpointStore(),
});
const boundaryResult = await boundaryKernel.run({ goalId: 'boundary-goal', attemptId: 'attempt-1', objective: 'Verify owner boundary adapter compatibility', actorPrincipalId: 'owner-1', workspaceId: 'workspace-1' });
assert.equal(boundaryResult.status, 'PASS');

const denied = createUniversalMindKernel({
  authorize: async () => false,
  policy: { evaluate: async () => ({ status: 'PASS', dispatchAuthorized: true }) },
  capabilities: { select: async () => ({ status: 'PASS', adapterId: 'x' }) },
  executor: { execute: async () => { throw Error('must not execute'); } },
  verification: { verify: async () => { throw Error('must not verify'); } },
  events: { append: async () => ({}), verify: async () => ({ valid: true }) },
  memory: { remember: async () => {} },
  checkpoints: createInMemoryCheckpointStore(),
});
await assert.rejects(() => denied.run({
  goalId: 'denied', attemptId: 'attempt-1', objective: 'Denied', actorPrincipalId: 'other',
  workspaceId: 'workspace-1',
}), /OWNER_POLICY_GATE_BLOCKED/);

const blockedPolicy = createUniversalMindKernel({
  authorize: async () => true,
  policy: { evaluate: async () => ({ status: 'BLOCKED', dispatchAuthorized: false, reason: 'missing_approval' }) },
  capabilities: { select: async () => ({ status: 'PASS', adapterId: 'x' }) },
  executor: { execute: async () => { throw Error('must not execute'); } },
  verification: { verify: async () => { throw Error('must not verify'); } },
  events: { append: async event => { events.push(event); return { sequence: events.length }; }, verify: async () => ({ valid: true }) },
  memory: { remember: async () => {} },
  checkpoints: createInMemoryCheckpointStore(),
});
const blocked = await blockedPolicy.run({
  goalId: 'blocked', attemptId: 'attempt-1', objective: 'Blocked', actorPrincipalId: 'owner-1', workspaceId: 'workspace-1',
});
assert.equal(blocked.status, 'BLOCKED');
assert.equal(blocked.stage, 'POLICY_CHECK');

const capabilityEvents = [];
let capabilityExecutions = 0;
const blockedCapabilityKernel = createUniversalMindKernel({
  authorize: async () => true,
  policy: { evaluate: async () => ({ status: 'PASS', dispatchAuthorized: true }) },
  capabilities: { select: async () => ({ status: 'BLOCKED', reason: 'required_sensor_unavailable' }) },
  executor: { execute: async () => { capabilityExecutions += 1; return { output: 'must not execute' }; } },
  verification: { verify: async () => { throw Error('must not verify'); } },
  events: { append: async event => { capabilityEvents.push(event); return { sequence: capabilityEvents.length }; }, verify: async () => ({ valid: true }) },
  memory: { remember: async () => {} },
  checkpoints: createInMemoryCheckpointStore(),
});
const capabilityBlocked = await blockedCapabilityKernel.run({
  goalId: 'capability-blocked', attemptId: 'attempt-1', objective: 'Block on missing capability',
  actorPrincipalId: 'owner-1', workspaceId: 'workspace-1',
});
assert.equal(capabilityBlocked.status, 'BLOCKED');
assert.equal(capabilityBlocked.stage, 'CAPABILITY_SELECTION');
assert.equal(capabilityExecutions, 0);
assert.equal(capabilityEvents.length, 1);
assert.equal(capabilityEvents[0].eventType, 'goal.capability_selection_blocked');

const recovery = await kernel.recover();
assert.equal(recovery.status, 'PASS');
assert.equal(recovery.pendingCount, 0);
assert.equal(recovery.automaticReplayPerformed, false);

// Simulate a crash after checkpoint creation: recovery must quarantine, not replay.
const interruptedStore = createInMemoryCheckpointStore([{
  checkpointId: 'crashed:attempt-1:execution', goalId: 'crashed', attemptId: 'attempt-1',
  stage: 'EXECUTION_READY', adapterId: 'adapter-1',
  createdAt: new Date().toISOString(), state: 'INCOMPLETE',
}]);
const interruptedKernel = createUniversalMindKernel({
  authorize: async () => true,
  policy: { evaluate: async () => ({ status: 'PASS', dispatchAuthorized: true }) },
  capabilities: { select: async () => ({ status: 'PASS', adapterId: 'adapter-1' }) },
  executor: { execute: async () => ({ output: 'unused' }) },
  verification: { verify: async () => ({ status: 'NOT_TESTED', verifierId: 'v', method: 'm' }) },
  events: { append: async () => ({}), verify: async () => ({ valid: true, checked: 0 }) },
  memory: { remember: async () => {} },
  checkpoints: interruptedStore,
});
const recovered = await interruptedKernel.recover();
assert.equal(recovered.status, 'REVIEW_REQUIRED');
assert.equal(recovered.items[0].status, 'RECOVERY_REVIEW_REQUIRED');
assert.equal(recovered.automaticReplayPerformed, false);

await checkpoints.save({ checkpointId: 'corrupt:attempt-1:execution', goalId: 'corrupt', attemptId: 'attempt-1', stage: 'EXECUTION_READY', adapterId: 'adapter-1', createdAt: new Date().toISOString(), state: 'INCOMPLETE' });
journalValid = false;
const corruptRecovery = await kernel.recover();
assert.equal(corruptRecovery.status, 'BLOCKED');
assert.equal(corruptRecovery.items[0].status, 'BLOCKED');

assert.throws(() => createUniversalMindKernel({}), /POLICY_EVALUATE_REQUIRED/);
console.log('Universal Mind executable kernel tests: PASS');
