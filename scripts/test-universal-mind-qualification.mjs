import assert from 'node:assert/strict';
import { MODEL_QUALIFICATION_POLICY, wilson95LowerBound, evaluateModelQualification, getModelOutputDisposition } from '../src/lib/universalMindQualification.js';
import { evaluateRoutingPolicy } from '../src/lib/universalMindRoutingPolicy.js';

assert.equal(MODEL_QUALIFICATION_POLICY.phaseOutDecisionRule, 'wilson_95_lower_bound >= phase_out_threshold');
assert.equal(MODEL_QUALIFICATION_POLICY.unqualifiedOutput, 'DRAFT_ONLY_REQUIRES_REVIEW');
assert.equal(MODEL_QUALIFICATION_POLICY.storeModelDigest, true);
assert.equal(MODEL_QUALIFICATION_POLICY.routingRules[0].id, 'R007');
assert.equal(wilson95LowerBound(0, 0), null);
assert.equal(wilson95LowerBound(11, 10), null);
assert.ok(Math.abs(wilson95LowerBound(100, 100) - 0.9630065017930143) < 1e-12);
assert.ok(wilson95LowerBound(99, 100) < 0.95);
assert.ok(wilson95LowerBound(200, 200) >= 0.95);

const evaluation = { modelDigest: 'sha256:model-a', datasetId: 'heldout-v1', datasetVersion: '1', datasetDigest: 'sha256:data-a', runId: 'run-001', evaluatorVersion: 'eval-v1', successes: 200, trials: 200, independentReviewStatus: 'PASS', independentReviewerRef: 'review/independent-1' };
const qualified = evaluateModelQualification({ evaluation, currentModelDigest: 'sha256:model-a' });
assert.equal(qualified.status, 'QUALIFIED_FOR_PHASE_OUT');
assert.equal(qualified.phaseOutEligible, true);
assert.equal(qualified.modelDigest, 'sha256:model-a');

const mismatch = evaluateModelQualification({ evaluation, currentModelDigest: 'sha256:model-b' });
assert.equal(mismatch.status, 'REQUALIFICATION_REQUIRED');
assert.equal(mismatch.routingRule, 'R007');
assert.equal(mismatch.errors[0], 'R007_MODEL_DIGEST_MISMATCH');

const provisional = evaluateModelQualification({ evaluation: { ...evaluation, successes: 99, trials: 100 }, currentModelDigest: 'sha256:model-a' });
assert.equal(provisional.status, 'PROVISIONAL');
assert.equal(provisional.phaseOutEligible, false);
assert.equal(provisional.outputDisposition, 'DRAFT_ONLY_REQUIRES_REVIEW');
assert.equal(getModelOutputDisposition({}).disposition, 'DRAFT_ONLY_REQUIRES_REVIEW');
assert.equal(getModelOutputDisposition({ modelDigest: 'sha256:model-b', qualification: qualified }).reason, 'R007_MODEL_DIGEST_MISMATCH');
assert.equal(getModelOutputDisposition({ modelDigest: 'sha256:model-a', qualification: qualified }).requiresReview, true);

const task = { taskId: 'r007-route', objective: 'Route an evaluation task', requiredCapabilities: ['reasoning'], dataClass: 'public', riskLevel: 'low', egressPolicy: 'public_only', operationalEligible: false };
const adapter = { providerId: 'qwen', adapterId: 'qwen-local', endpointId: 'local-runtime', enabled: true, authenticated: true, health: 'healthy', executionBoundary: 'local', capabilities: ['reasoning'], modelId: 'qwen-candidate', modelDigest: 'sha256:model-b', qualification: qualified };
const mismatchRoute = evaluateRoutingPolicy(task, [adapter]);
assert.equal(mismatchRoute.allowed, false);
assert.equal(mismatchRoute.rejected[0].ruleId, 'R007');
assert.equal(mismatchRoute.rejected[0].reason, 'REQUIRE_REQUALIFICATION');
const unqualifiedRoute = evaluateRoutingPolicy(task, [{ ...adapter, qualification: null }]);
assert.equal(unqualifiedRoute.allowed, true);
assert.equal(unqualifiedRoute.candidates[0].outputDisposition, 'DRAFT_ONLY_REQUIRES_REVIEW');
assert.equal(unqualifiedRoute.candidates[0].requiresReview, true);

console.log('Universal Mind model qualification and R007 tests: PASS');
