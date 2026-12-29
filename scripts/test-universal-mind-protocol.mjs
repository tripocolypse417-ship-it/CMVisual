import assert from 'node:assert/strict';
import {
  UNIVERSAL_MIND_PROTOCOL, createMessageEnvelope, validateMessageEnvelope,
  canActorPostMessage, authorizeProtectedAction, validateTaskContract,
} from '../src/lib/universalMindProtocol.js';

const base = {
  message_id: 'msg-001',
  actor: { actor_id: 'chatgpt-system-a', actor_type: 'agent', provider: 'openai' },
  channel: 'engineering', kind: 'discussion',
  created_at: '2026-12-28T12:00:00.000Z',
  body: 'Review the shared journal design.',
  source_refs: [{ kind: 'DOCUMENT', id: 'docs/architecture.md' }],
  sensitivity: 'project',
};
const message = createMessageEnvelope(base);
assert.equal(message.protocol, UNIVERSAL_MIND_PROTOCOL);
assert.equal(Object.isFrozen(message), true);
assert.equal(Object.isFrozen(message.actor), true);
assert.deepEqual(validateMessageEnvelope(message), []);
assert.ok(validateMessageEnvelope({ ...base, channel: 'unknown' }).includes('CHANNEL_INVALID'));
assert.ok(validateMessageEnvelope({ ...base, evidence_class: 'GUESSED' }).includes('EVIDENCE_CLASS_INVALID'));
assert.throws(() => createMessageEnvelope({ ...base, body: '' }), /UNIVERSAL_MIND_MESSAGE_INVALID/);

const agent = { actor_id: 'claude-system-b', actor_type: 'agent', provider: 'anthropic' };
const owner = { actor_id: 'owner', actor_type: 'human' };
assert.equal(canActorPostMessage(agent, 'discussion'), true);
assert.equal(canActorPostMessage(agent, 'approval_decision'), false);
assert.equal(canActorPostMessage(owner, 'approval_decision'), true);
assert.equal(authorizeProtectedAction(agent, 'deploy').allowed, false);
assert.equal(authorizeProtectedAction(owner, 'deploy').allowed, true);
assert.equal(authorizeProtectedAction(owner, 'unlisted_action').allowed, false);

const task = {
  task_id: 'task-001', title: 'Implement shared message protocol',
  objective: 'Create a provider-neutral message contract.',
  scope: ['src/lib/universalMindProtocol.js'],
  acceptance_criteria: ['Invalid messages are rejected.'],
  forbidden_actions: ['merge','deploy','submit','purchase','delete_source_evidence','delete_project_data','change_protected_rule','control_physical_equipment','access_secret','rotate_signing_key'],
  operational_eligible: false,
};
assert.deepEqual(validateTaskContract(task), []);
assert.ok(validateTaskContract({ ...task, forbidden_actions: ['deploy'] }).includes('TASK_MUST_PRESERVE_ALL_PROTECTED_ACTIONS'));
assert.ok(validateTaskContract({ ...task, operational_eligible: true }).includes('TASK_MUST_DEFAULT_TO_NON_OPERATIONAL'));
console.log('Universal Mind protocol contract tests: PASS');
