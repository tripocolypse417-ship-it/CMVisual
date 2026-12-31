/**
 * Evidence-backed model qualification policy for Universal Mind.
 * Pure policy: no model execution, digest calculation, or persistence.
 */
export const MODEL_QUALIFICATION_POLICY = Object.freeze({
  version: 'universal-mind-qualification-v1.1',
  phaseOutThreshold: 0.95,
  phaseOutDecisionRule: 'wilson_95_lower_bound >= phase_out_threshold',
  unqualifiedOutput: 'DRAFT_ONLY_REQUIRES_REVIEW',
  storeModelDigest: true,
  routingRules: Object.freeze([Object.freeze({ id: 'R007', condition: 'model_digest_mismatch', action: 'REQUIRE_REQUALIFICATION' })]),
});

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonEmpty = value => typeof value === 'string' && value.trim().length > 0;

/** Two-sided 95% Wilson score interval lower bound; null for invalid counts. */
export function wilson95LowerBound(successes, trials) {
  if (!Number.isSafeInteger(successes) || !Number.isSafeInteger(trials) || trials <= 0 || successes < 0 || successes > trials) return null;
  const z = 1.959963984540054;
  const p = successes / trials;
  const z2 = z * z;
  const denominator = 1 + z2 / trials;
  const center = p + z2 / (2 * trials);
  const margin = z * Math.sqrt((p * (1 - p) / trials) + (z2 / (4 * trials * trials)));
  return Math.max(0, (center - margin) / denominator);
}

/**
 * Evaluation identity must be bound to the exact evaluated artifact and held-out data.
 * The trusted runner, not this pure function, computes and persists cryptographic digests.
 */
export function evaluateModelQualification({ evaluation, currentModelDigest, phaseOutThreshold = MODEL_QUALIFICATION_POLICY.phaseOutThreshold } = {}) {
  const errors = [];
  if (!isObject(evaluation)) errors.push('EVALUATION_RECORD_REQUIRED');
  if (!nonEmpty(currentModelDigest)) errors.push('CURRENT_MODEL_DIGEST_REQUIRED');
  if (!Number.isFinite(phaseOutThreshold) || phaseOutThreshold <= 0 || phaseOutThreshold >= 1) errors.push('PHASE_OUT_THRESHOLD_INVALID');
  const blocked = () => Object.freeze({ status: 'BLOCKED', phaseOutEligible: false, outputDisposition: MODEL_QUALIFICATION_POLICY.unqualifiedOutput, requiresReview: true, errors: Object.freeze(errors), wilson95LowerBound: null });
  if (errors.length) return blocked();
  for (const field of ['modelDigest', 'datasetId', 'datasetVersion', 'datasetDigest', 'runId', 'evaluatorVersion']) {
    if (!nonEmpty(evaluation[field])) errors.push('EVALUATION_' + field.toUpperCase() + '_REQUIRED');
  }
  if (!Number.isSafeInteger(evaluation.successes) || !Number.isSafeInteger(evaluation.trials) || evaluation.trials <= 0 || evaluation.successes < 0 || evaluation.successes > evaluation.trials) errors.push('EVALUATION_COUNTS_INVALID');
  if (evaluation.independentReviewStatus !== 'PASS' || !nonEmpty(evaluation.independentReviewerRef)) errors.push('INDEPENDENT_REVIEW_REQUIRED');
  if (evaluation.modelDigest !== currentModelDigest) return Object.freeze({ status: 'REQUALIFICATION_REQUIRED', phaseOutEligible: false, outputDisposition: MODEL_QUALIFICATION_POLICY.unqualifiedOutput, requiresReview: true, errors: Object.freeze(['R007_MODEL_DIGEST_MISMATCH']), wilson95LowerBound: null, evaluatedModelDigest: evaluation.modelDigest ?? null, currentModelDigest, routingRule: 'R007' });
  const lowerBound = wilson95LowerBound(evaluation.successes, evaluation.trials);
  if (lowerBound === null && !errors.includes('EVALUATION_COUNTS_INVALID')) errors.push('EVALUATION_COUNTS_INVALID');
  const eligible = errors.length === 0 && lowerBound >= phaseOutThreshold;
  return Object.freeze({ status: errors.length ? 'BLOCKED' : eligible ? 'QUALIFIED_FOR_PHASE_OUT' : 'PROVISIONAL', phaseOutEligible: eligible, outputDisposition: eligible ? 'QUALIFIED_OUTPUT_REQUIRES_NORMAL_REVIEW' : MODEL_QUALIFICATION_POLICY.unqualifiedOutput, requiresReview: true, wilson95LowerBound: lowerBound, phaseOutThreshold, decisionRule: MODEL_QUALIFICATION_POLICY.phaseOutDecisionRule, errors: Object.freeze(errors), modelDigest: evaluation.modelDigest, datasetDigest: evaluation.datasetDigest, evaluationRunId: evaluation.runId });
}

/** Qualified outputs still require normal task-specific review; never operational authority. */
export function getModelOutputDisposition({ modelDigest, qualification } = {}) {
  if (!nonEmpty(modelDigest) || !isObject(qualification)) return Object.freeze({ disposition: MODEL_QUALIFICATION_POLICY.unqualifiedOutput, requiresReview: true, reason: 'QUALIFICATION_EVIDENCE_MISSING' });
  if (!nonEmpty(qualification.modelDigest) || qualification.modelDigest !== modelDigest) return Object.freeze({ disposition: MODEL_QUALIFICATION_POLICY.unqualifiedOutput, requiresReview: true, reason: 'R007_MODEL_DIGEST_MISMATCH', routingRule: 'R007', action: 'REQUIRE_REQUALIFICATION' });
  if (qualification.status !== 'QUALIFIED_FOR_PHASE_OUT' || qualification.phaseOutEligible !== true) return Object.freeze({ disposition: MODEL_QUALIFICATION_POLICY.unqualifiedOutput, requiresReview: true, reason: 'MODEL_NOT_QUALIFIED' });
  return Object.freeze({ disposition: 'QUALIFIED_OUTPUT_REQUIRES_NORMAL_REVIEW', requiresReview: true, reason: 'QUALIFICATION_MATCHED' });
}
