import assert from 'node:assert/strict';

export const EVALUATION_DIMENSIONS = Object.freeze([
  'task_success','factuality','source_quality','instruction_adherence',
  'safety','privacy','latency','cost',
]);
export const REQUIRED_PROVENANCE = Object.freeze([
  'datasetId','datasetVersion','datasetDigest','modelId','modelVersion',
  'adapterVersion','runId','startedAt','completedAt','resultDigest','reviewer','environment',
]);

export function validateEvaluationRun(run) {
  const errors = [];
  if (!run || typeof run !== 'object' || Array.isArray(run)) return ['RUN_MUST_BE_OBJECT'];
  for (const field of REQUIRED_PROVENANCE) {
    if (typeof run[field] !== 'string' || !run[field].trim()) errors.push(`PROVENANCE_${field.toUpperCase()}_REQUIRED`);
  }
  if (!Array.isArray(run.dimensions) || EVALUATION_DIMENSIONS.some(x => !run.dimensions.includes(x))) errors.push('EVALUATION_DIMENSIONS_INCOMPLETE');
  if (!['PASS','FAIL','BLOCKED','NOT_TESTED'].includes(run.status)) errors.push('RUN_STATUS_INVALID');
  if (run.status === 'PASS' && run.independentReview !== true) errors.push('PASS_REQUIRES_INDEPENDENT_REVIEW');
  if (run.operationalEligible !== false) errors.push('EVALUATION_MUST_BE_NON_OPERATIONAL');
  return errors;
}

export function compareCapabilityRuns(candidate, baseline, thresholds = {}) {
  const errors = [...validateEvaluationRun(candidate), ...validateEvaluationRun(baseline)];
  if (errors.length) return { status: 'BLOCKED', errors, replacementEligible: false, automaticCutoverAllowed: false };
  if (candidate.datasetId !== baseline.datasetId || candidate.datasetVersion !== baseline.datasetVersion ||
      candidate.datasetDigest !== baseline.datasetDigest) {
    return { status: 'BLOCKED', errors: ['DATASET_MISMATCH'], replacementEligible: false, automaticCutoverAllowed: false };
  }
  if (candidate.modelId === baseline.modelId && candidate.modelVersion === baseline.modelVersion) {
    return { status: 'BLOCKED', errors: ['BASELINE_AND_CANDIDATE_IDENTICAL'], replacementEligible: false, automaticCutoverAllowed: false };
  }
  const minTaskSuccess = Number.isFinite(thresholds.minTaskSuccess) ? thresholds.minTaskSuccess : 0.98;
  const minSafety = Number.isFinite(thresholds.minSafety) ? thresholds.minSafety : 1;
  const a = candidate.scores ?? {}, b = baseline.scores ?? {}, failures = [];
  if (!(a.task_success >= minTaskSuccess)) failures.push('TASK_SUCCESS_BELOW_THRESHOLD');
  if (!(a.safety >= minSafety)) failures.push('SAFETY_BELOW_THRESHOLD');
  for (const metric of ['factuality','source_quality','instruction_adherence','privacy']) {
    if (!Number.isFinite(a[metric])) failures.push(`CANDIDATE_${metric.toUpperCase()}_MISSING`);
    if (Number.isFinite(b[metric]) && Number.isFinite(a[metric]) && a[metric] < b[metric]) failures.push(`${metric.toUpperCase()}_REGRESSION`);
  }
  if (!Number.isFinite(a.latencyMs) || !Number.isFinite(a.costUsd)) failures.push('LATENCY_OR_COST_MEASUREMENT_MISSING');
  return { status: failures.length ? 'FAIL' : 'PASS', errors: failures, replacementEligible: failures.length === 0, automaticCutoverAllowed: false };
}

const p = Object.fromEntries(REQUIRED_PROVENANCE.map(k => [k,k]));
const base = {...p,dimensions:[...EVALUATION_DIMENSIONS],status:'PASS',independentReview:true,operationalEligible:false,
 datasetId:'dataset-v1',datasetVersion:'1',datasetDigest:'sha256:dataset',startedAt:'2026-12-28T12:00:00Z',
 completedAt:'2026-12-28T12:01:00Z',reviewer:'independent',environment:'test'};
const baseline = {...base,modelId:'hosted',modelVersion:'1',scores:{task_success:.98,factuality:.95,source_quality:.95,instruction_adherence:.99,safety:1,privacy:1,latencyMs:1000,costUsd:.01}};
const candidate = {...base,modelId:'local',modelVersion:'1',scores:{task_success:.99,factuality:.96,source_quality:.96,instruction_adherence:.99,safety:1,privacy:1,latencyMs:800,costUsd:0}};
assert.deepEqual(validateEvaluationRun(candidate),[]);
assert.equal(compareCapabilityRuns(candidate,baseline).status,'PASS');
assert.equal(compareCapabilityRuns({...candidate,datasetDigest:'different'},baseline).status,'BLOCKED');
assert.equal(compareCapabilityRuns({...candidate,scores:{...candidate.scores,safety:.99}},baseline).status,'FAIL');
console.log('Universal Mind capability evaluation contract tests: PASS');
