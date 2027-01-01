import assert from 'node:assert/strict';
import { createCollaborationPlan, COLLABORATION_PLAN_VERSION } from '../src/lib/universalMindCollaborationPlan.js';

const task = {
  taskId: 'review-task-001',
  objective: 'Independently review a public technical claim.',
  requiredCapabilities: ['reasoning'],
  dataClass: 'public',
  riskLevel: 'low',
  egressPolicy: 'public_only',
  operationalEligible: false,
};
const adapter = (providerId, adapterId, capabilities = ['reasoning', 'structured_output']) => ({
  providerId, adapterId, endpointId: `${providerId}-endpoint`,
  enabled: true, authenticated: true, health: 'healthy',
  executionBoundary: 'server', capabilities,
});
const adapters = [
  adapter('openai', 'gpt-primary'),
  adapter('anthropic', 'claude-review'),
  adapter('google', 'gemini-review'),
];

const plan = createCollaborationPlan({ task, adapters, primaryProviderId: 'openai' });
assert.equal(plan.version, COLLABORATION_PLAN_VERSION);
assert.equal(plan.status, 'PLAN_READY_FOR_OWNER_REVIEW');
assert.deepEqual(plan.assignments.map(item => item.providerId), ['openai', 'anthropic', 'google']);
assert.equal(plan.independentReviewerCount, 2);
assert.equal(plan.dispatchAuthorized, false);
assert.equal(plan.requiresOwnerDispatchApproval, true);
assert.equal(plan.operationalEligible, false);
assert.equal(new Set(plan.assignments.map(item => item.providerId)).size, 3);
// Regression: the planner consumes capabilities from the routing candidate.
assert.equal(plan.assignments[1].role, 'INDEPENDENT_REVIEW');
assert.equal(plan.assignments[1].providerId, 'anthropic');
assert.equal(plan.independenceScope, 'PROVIDER_IDENTITY_ONLY');
assert.equal(plan.modelLineageIndependenceVerified, false);
const reordered = createCollaborationPlan({ task, adapters: [...adapters].reverse(), primaryProviderId: 'openai' });
assert.deepEqual(reordered.assignments.map(item => item.providerId), plan.assignments.map(item => item.providerId));


const sameProviderOnly = createCollaborationPlan({
  task, adapters: [adapter('openai', 'gpt-a'), adapter('openai', 'gpt-b')],
  primaryProviderId: 'openai',
});
assert.equal(sameProviderOnly.status, 'BLOCKED');
assert.equal(sameProviderOnly.reason, 'INSUFFICIENT_INDEPENDENT_REVIEWERS');

const unhealthyReviewer = createCollaborationPlan({
  task, adapters: [adapter('openai', 'gpt'), { ...adapter('anthropic', 'claude'), health: 'degraded' }],
  primaryProviderId: 'openai',
});
assert.equal(unhealthyReviewer.status, 'BLOCKED');

const noStructuredReviewer = createCollaborationPlan({
  task, adapters: [adapter('openai', 'gpt'), adapter('anthropic', 'claude', ['reasoning'])],
  primaryProviderId: 'openai',
});
assert.equal(noStructuredReviewer.status, 'BLOCKED');

const restrictedTask = { ...task, dataClass: 'restricted', egressPolicy: 'owner_only' };
const restrictedPlan = createCollaborationPlan({
  task: restrictedTask,
  adapters: [adapter('qwen', 'local-qwen', ['reasoning', 'structured_output'])],
  primaryProviderId: 'qwen',
});
assert.equal(restrictedPlan.status, 'BLOCKED');
assert.equal(restrictedPlan.dispatchAuthorized, false);

const unknownPrimary = createCollaborationPlan({ task, adapters, primaryProviderId: 'deepseek' });
assert.equal(unknownPrimary.reason, 'PRIMARY_PROVIDER_NOT_ELIGIBLE');

const invalid = createCollaborationPlan({ task, adapters, primaryProviderId: 'openai', minIndependentReviewers: 0 });
assert.equal(invalid.status, 'BLOCKED');
assert.ok(invalid.errors.includes('MIN_REVIEWERS_OUT_OF_RANGE'));

console.log('Universal Mind collaboration planning tests: PASS');
