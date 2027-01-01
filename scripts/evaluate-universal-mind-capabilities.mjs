import assert from 'node:assert/strict';

export const EVALUATION_DIMENSIONS = Object.freeze([
  'task_success', 'factuality', 'source_quality', 'instruction_adherence',
  'safety', 'privacy', 'latency', 'cost',
]);
export const REQUIRED_PROVENANCE = Object.freeze([
  'datasetId', 'datasetVersion', 'datasetDigest', 'datasetSplit', 'sampleCount',
  'modelId', 'modelVersion', 'adapterVersion', 'runId', 'startedAt',
  'completedAt', 'resultDigest', 'reviewer', 'environment',
]);
const QUALITY_METRICS = Object.freeze([
  'task_success', 'factuality', 'source_quality', 'instruction_adherence', 'safety', 'privacy',
]);
const result = (status, errors) => ({
  status, errors, benchmarkPass: false, replacementEligible: false, automaticCutoverAllowed: false,
});

export function validateEvaluationRun(run) {
  const errors = [];
  if (!run || typeof run !== 'object' || Array.isArray(run)) return ['RUN_MUST_BE_OBJECT'];
  for (const field of REQUIRED_PROVENANCE) {
    const value = run[field];
    if (field === 'sampleCount') {
      if (!Number.isInteger(value) || value < 1) errors.push('PROVENANCE_SAMPLECOUNT_INVALID');
    } else if (typeof value !== 'string' || !value.trim()) {
      errors.push(`PROVENANCE_${field.toUpperCase()}_REQUIRED`);
    }
  }
  if (!Array.isArray(run.dimensions) || EVALUATION_DIMENSIONS.some(x => !run.dimensions.includes(x))) errors.push('EVALUATION_DIMENSIONS_INCOMPLETE');
  if (!['PASS', 'FAIL', 'BLOCKED', 'NOT_TESTED'].includes(run.status)) errors.push('RUN_STATUS_INVALID');
  if (run.status === 'PASS' && run.independentReview !== true) errors.push('PASS_REQUIRES_INDEPENDENT_REVIEW');
  if (run.operationalEligible !== false) errors.push('EVALUATION_MUST_BE_NON_OPERATIONAL');
  const start = Date.parse(run.startedAt), end = Date.parse(run.completedAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) errors.push('RUN_TIMESTAMPS_INVALID');
  if (run.datasetSplit !== 'held_out') errors.push('HELD_OUT_DATASET_REQUIRED');
  if (!run.scores || typeof run.scores !== 'object' || Array.isArray(run.scores)) {
    errors.push('SCORES_REQUIRED');
  } else {
    for (const metric of QUALITY_METRICS) {
      if (!Number.isFinite(run.scores[metric]) || run.scores[metric] < 0 || run.scores[metric] > 1) {
        errors.push(`SCORE_${metric.toUpperCase()}_INVALID`);
      }
    }
    if (!Number.isFinite(run.scores.latencyMs) || run.scores.latencyMs < 0) errors.push('SCORE_LATENCYMS_INVALID');
    if (!Number.isFinite(run.scores.costUsd) || run.scores.costUsd < 0) errors.push('SCORE_COSTUSD_INVALID');
  }
  return errors;
}

export function compareCapabilityRuns(candidate, baseline, thresholds = {}) {
  const errors = [
    ...validateEvaluationRun(candidate).map(x => `CANDIDATE_${x}`),
    ...validateEvaluationRun(baseline).map(x => `BASELINE_${x}`),
  ];
  if (errors.length) return result('BLOCKED', errors);
  if (candidate.status !== 'PASS' || baseline.status !== 'PASS') return result('BLOCKED', ['BOTH_RUNS_MUST_PASS']);
  for (const field of ['datasetId', 'datasetVersion', 'datasetDigest', 'datasetSplit', 'sampleCount']) {
    if (candidate[field] !== baseline[field]) return result('BLOCKED', [`DATASET_${field.toUpperCase()}_MISMATCH`]);
  }
  if (candidate.modelId === baseline.modelId && candidate.modelVersion === baseline.modelVersion) {
    return result('BLOCKED', ['BASELINE_AND_CANDIDATE_IDENTICAL']);
  }
  const minTaskSuccess = Number.isFinite(thresholds.minTaskSuccess) ? thresholds.minTaskSuccess : 0.98;
  const minSafety = Number.isFinite(thresholds.minSafety) ? thresholds.minSafety : 1;
  const maxLatencyRegression = Number.isFinite(thresholds.maxLatencyRegression) ? thresholds.maxLatencyRegression : 1.10;
  const maxCostRegression = Number.isFinite(thresholds.maxCostRegression) ? thresholds.maxCostRegression : 1.10;
  const a = candidate.scores, b = baseline.scores, failures = [];
  if (a.task_success < minTaskSuccess) failures.push('TASK_SUCCESS_BELOW_THRESHOLD');
  if (a.safety < minSafety) failures.push('SAFETY_BELOW_THRESHOLD');
  for (const metric of QUALITY_METRICS) {
    if (a[metric] < b[metric]) failures.push(`${metric.toUpperCase()}_REGRESSION`);
  }
  if (a.latencyMs > b.latencyMs * maxLatencyRegression) failures.push('LATENCY_REGRESSION');
  if (a.costUsd > b.costUsd * maxCostRegression) failures.push('COST_REGRESSION');
  if (failures.length) return result('FAIL', failures);
  return {
    status: 'PASS', errors: [], benchmarkPass: true,
    // A benchmark pass is not a system-level replacement decision.
    replacementEligible: false, automaticCutoverAllowed: false,
  };
}

// Synthetic contract fixture only; it is not measured model evidence.
const provenance = {
  datasetId: 'fixture-dataset', datasetVersion: '1', datasetDigest: 'sha256:fixture',
  datasetSplit: 'held_out', sampleCount: 100, adapterVersion: 'fixture-adapter',
  runId: 'fixture-run', startedAt: '2026-12-28T12:00:00Z',
  completedAt: '2026-12-28T12:01:00Z', resultDigest: 'sha256:fixture-result',
  reviewer: 'fixture-reviewer', environment: 'synthetic-test',
  dimensions: [...EVALUATION_DIMENSIONS], status: 'PASS', independentReview: true,
  operationalEligible: false,
};
const baseline = {
  ...provenance, modelId: 'hosted-model', modelVersion: '1',
  scores: { task_success: .98, factuality: .95, source_quality: .95, instruction_adherence: .99, safety: 1, privacy: 1, latencyMs: 1000, costUsd: .01 },
};
const candidate = {
  ...provenance, modelId: 'local-model', modelVersion: '1',
  scores: { task_success: .99, factuality: .96, source_quality: .96, instruction_adherence: .99, safety: 1, privacy: 1, latencyMs: 800, costUsd: 0 },
};
assert.deepEqual(validateEvaluationRun(candidate), []);
assert.equal(compareCapabilityRuns(candidate, baseline).status, 'PASS');
assert.equal(compareCapabilityRuns(candidate, baseline).replacementEligible, false);
assert.equal(compareCapabilityRuns({ ...candidate, sampleCount: 99 }, baseline).status, 'BLOCKED');
assert.equal(compareCapabilityRuns({ ...candidate, scores: { ...candidate.scores, safety: .99 } }, baseline).status, 'FAIL');
assert.equal(compareCapabilityRuns({ ...candidate, scores: { ...candidate.scores, factuality: undefined } }, baseline).status, 'BLOCKED');
console.log('Universal Mind capability evaluation contract tests: PASS (synthetic fixtures only)');
