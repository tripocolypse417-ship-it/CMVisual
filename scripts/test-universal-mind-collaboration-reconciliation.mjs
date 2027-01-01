import assert from 'node:assert/strict';
import { createCollaborationPlan } from '../src/lib/universalMindCollaborationPlan.js';
import { reconcileCollaborationResults } from '../src/lib/universalMindCollaborationReconciliation.js';

const digest = char => char.repeat(64);
const task = {
  taskId: 'reconcile-001', objective: 'Review evidence.',
  requiredCapabilities: ['reasoning'], dataClass: 'public',
  riskLevel: 'low', egressPolicy: 'public_only', operationalEligible: false,
};
const adapter = providerId => ({
  providerId, adapterId: `${providerId}-adapter`, endpointId: `${providerId}-endpoint`,
  enabled: true, authenticated: true, health: 'healthy',
  executionBoundary: 'server', capabilities: ['reasoning', 'structured_output'],
});
const plan = createCollaborationPlan({
  task, adapters: [adapter('openai'), adapter('anthropic'), adapter('google')],
  primaryProviderId: 'openai',
});
const primary = {
  taskId: task.taskId, assignmentId: plan.assignments[0].assignmentId,
  providerId: 'openai', runId: 'run-primary', modelId: 'gpt-model',
  modelDigest: digest('a'), resultDigest: digest('b'), evidenceRefs: [{ kind: 'commit', id: 'abc123' }],
};
const review = (assignment, verdict = 'CONCUR') => ({
  taskId: task.taskId, assignmentId: assignment.assignmentId,
  providerId: assignment.providerId, runId: `run-${assignment.providerId}`,
  modelId: `${assignment.providerId}-model`,
  modelDigest: digest(assignment.providerId === 'anthropic' ? 'c' : 'd'),
  resultDigest: digest(assignment.providerId === 'anthropic' ? 'e' : 'f'),
  evidenceRefs: [{ kind: 'test', id: 'test-run-1' }],
  verdict, findings: [],
});
const [claude, gemini] = plan.assignments.slice(1);

const complete = reconcileCollaborationResults({
  plan, primaryResult: primary, reviewerResults: [review(claude), review(gemini)],
});
assert.equal(complete.status, 'READY_FOR_HUMAN_REVIEW');
assert.equal(complete.acceptedResultCount, 3);
assert.equal(complete.requiresHumanReview, true);
assert.equal(complete.semanticTruthEstablished, false);
assert.equal(complete.independenceScope, 'PROVIDER_IDENTITY_ONLY');
assert.equal(complete.modelLineageIndependenceVerified, false);
assert.equal(complete.modelQualified, false);
assert.equal(complete.dispatchAuthorized, false);

const challenge = reconcileCollaborationResults({
  plan, primaryResult: primary, reviewerResults: [{ ...review(claude, 'CHALLENGE'), findings: [{ severity: 'high', description: 'Missing source verification.', evidenceRefs: [{ kind: 'source', id: 'source-42' }] }] }, review(gemini)],
});
assert.equal(challenge.status, 'DISAGREEMENT_REQUIRES_HUMAN_REVIEW');
assert.deepEqual(challenge.challengedAssignments, [claude.assignmentId]);

const unsupportedChallenge = reconcileCollaborationResults({
  plan, primaryResult: primary, reviewerResults: [review(claude, 'CHALLENGE'), review(gemini)],
});
assert.equal(unsupportedChallenge.status, 'BLOCKED');
assert.ok(unsupportedChallenge.errors.includes('CHALLENGE_REQUIRES_EVIDENCED_FINDINGS'));

const missing = reconcileCollaborationResults({
  plan, primaryResult: primary, reviewerResults: [review(claude)],
});
assert.equal(missing.status, 'INCOMPLETE');
assert.deepEqual(missing.missingAssignments, [gemini.assignmentId]);

const noSourceRefs = reconcileCollaborationResults({
  plan, primaryResult: { ...primary, evidenceRefs: [] },
  reviewerResults: [review(claude), review(gemini)],
});
assert.equal(noSourceRefs.status, 'BLOCKED');

const digestMissing = reconcileCollaborationResults({
  plan, primaryResult: { ...primary, modelDigest: null },
  reviewerResults: [review(claude), review(gemini)],
});
assert.equal(digestMissing.status, 'BLOCKED');
assert.equal(digestMissing.reason, 'PRIMARY_RESULT_INVALID');

const wrongProvider = reconcileCollaborationResults({
  plan, primaryResult: primary,
  reviewerResults: [review({ ...claude, providerId: 'openai' }), review(gemini)],
});
assert.equal(wrongProvider.status, 'BLOCKED');

const duplicate = reconcileCollaborationResults({
  plan, primaryResult: primary, reviewerResults: [review(claude), review(claude)],
});
assert.equal(duplicate.status, 'BLOCKED');

const unassigned = reconcileCollaborationResults({
  plan, primaryResult: primary,
  reviewerResults: [review(claude), review(gemini), { ...review(gemini), assignmentId: 'not-in-plan' }],
});
assert.equal(unassigned.status, 'BLOCKED');
assert.equal(unassigned.reason, 'REVIEW_RESULT_UNASSIGNED');

const unsafePlan = reconcileCollaborationResults({
  plan: { ...plan, dispatchAuthorized: true }, primaryResult: primary,
  reviewerResults: [review(claude), review(gemini)],
});
assert.equal(unsafePlan.status, 'BLOCKED');

console.log('Universal Mind collaboration reconciliation tests: PASS');
