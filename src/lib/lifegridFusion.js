/**
 * LIFEGRID evidence fusion kernel.
 *
 * This module fuses explicitly calibrated likelihood evidence. It does not
 * infer likelihood ratios from model confidence, sensor availability, or
 * repeated samples. Correlated observations are capped within a correlation
 * group so one physical source cannot masquerade as independent corroboration.
 *
 * Output is decision support only; it never authorizes life-critical control.
 */
const finite = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
  ? Number(value) : null;

const clampProbability = value => Math.min(1 - 1e-9, Math.max(1e-9, value));
const logit = probability => Math.log(clampProbability(probability) / (1 - clampProbability(probability)));
const logistic = value => 1 / (1 + Math.exp(-value));

const parseTime = value => {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.getTime() : null;
  if (finite(value) !== null) {
    const n = Number(value);
    return n >= 1e9 && n < 1e11 ? n * 1000 : n;
  }
  if (typeof value !== 'string' || !value.trim()) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const normalizeDirection = value => {
  const direction = String(value || '').toUpperCase();
  return direction === 'SUPPORT' || direction === 'REFUTE' ? direction : null;
};

/**
 * Validate one evidence item. A calibrated likelihoodRatio is mandatory:
 * values > 1 support the hypothesis; values < 1 refute it.
 */
export function assessFusionEvidence(item, { now = Date.now(), maxAgeMs = 30000 } = {}) {
  const reasons = [];
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    return { accepted: false, reasons: ['INVALID_ITEM'] };
  }
  if (!String(item.evidenceId || '').trim()) reasons.push('MISSING_EVIDENCE_ID');
  if (!String(item.hypothesisId || '').trim()) reasons.push('MISSING_HYPOTHESIS_ID');
  if (!String(item.sourceId || '').trim()) reasons.push('MISSING_SOURCE_ID');
  if (!String(item.calibrationReference || '').trim()) reasons.push('MISSING_CALIBRATION_REFERENCE');

  const ratio = finite(item.likelihoodRatio);
  if (ratio === null || ratio <= 0) reasons.push('INVALID_OR_UNCALIBRATED_LIKELIHOOD_RATIO');

  const observedAt = parseTime(item.observedAt);
  const nowMs = parseTime(now);
  if (observedAt === null) reasons.push('MISSING_OR_INVALID_OBSERVED_TIME');
  else if (nowMs === null || observedAt > nowMs + 30000) reasons.push('FUTURE_OR_UNCOMPARABLE_TIME');
  else if (nowMs - observedAt > maxAgeMs) reasons.push('STALE_EVIDENCE');

  const evidenceClass = String(item.evidenceClass || '').toUpperCase();
  if (!['MEASURED', 'FEDERATED_MEASURED', 'DERIVED', 'INFERRED'].includes(evidenceClass)) {
    reasons.push('INELIGIBLE_EVIDENCE_CLASS');
  }
  const integrity = String(item.integrityState || '').toUpperCase();
  if (!['CHECKSUMMED', 'VERIFIED'].includes(integrity)) reasons.push('INTEGRITY_NOT_ESTABLISHED');

  const quality = String(item.qualityStatus || 'ACCEPTED').toUpperCase();
  if (!['ACCEPTED'].includes(quality)) reasons.push('QUALITY_NOT_ACCEPTED');

  const direction = normalizeDirection(item.direction);
  if (!direction) reasons.push('INVALID_EVIDENCE_DIRECTION');

  if (ratio !== null && ratio > 0 && direction &&
      ((direction === 'SUPPORT' && ratio < 1) || (direction === 'REFUTE' && ratio > 1))) {
    reasons.push('DIRECTION_LIKELIHOOD_RATIO_MISMATCH');
  }

  const reliability = finite(item.reliability);
  if (reliability === null || reliability < 0 || reliability > 1) reasons.push('INVALID_RELIABILITY');

  return {
    accepted: reasons.length === 0,
    reasons,
    evidenceId: item.evidenceId || null,
    hypothesisId: item.hypothesisId || null,
    sourceId: item.sourceId || null,
    correlationGroup: String(item.correlationGroup || item.sourceId || ''),
    direction,
    likelihoodRatio: ratio,
    reliability,
    observedAt,
    evidenceClass,
    integrityState: integrity
  };
}

/**
 * Reliability tempers calibrated log-likelihood evidence toward neutrality.
 * Repeated evidence in one correlation group contributes only the strongest
 * absolute log-likelihood term; it is never multiplied as if independent.
 */
export function fuseHypothesisEvidence(items = [], options = {}) {
  const prior = finite(options.priorProbability);
  const now = options.now ?? Date.now();
  const maxAgeMs = finite(options.maxAgeMs) ?? 30000;
  if (prior === null || prior <= 0 || prior >= 1) {
    return {
      hypothesisId: options.hypothesisId || null,
      status: 'BLOCKED',
      probability: null,
      reasons: ['VALID_PRIOR_PROBABILITY_REQUIRED'],
      acceptedEvidenceIds: [],
      rejectedEvidence: []
    };
  }

  const assessments = (Array.isArray(items) ? items : []).map(item =>
    assessFusionEvidence(item, { now, maxAgeMs })
  );
  const rejectedEvidence = assessments.filter(result => !result.accepted)
    .map(result => ({ evidenceId: result.evidenceId, reasons: result.reasons }));
  const accepted = assessments.filter(result => result.accepted &&
    (!options.hypothesisId || result.hypothesisId === options.hypothesisId));

  if (!accepted.length) {
    return {
      hypothesisId: options.hypothesisId || null,
      status: 'INSUFFICIENT_EVIDENCE',
      probability: null,
      priorProbability: prior,
      acceptedEvidenceIds: [],
      rejectedEvidence
    };
  }

  const groups = new Map();
  for (const evidence of accepted) {
    const signed = Math.log(evidence.likelihoodRatio) * evidence.reliability;
    const current = groups.get(evidence.correlationGroup);
    if (!current || Math.abs(signed) > Math.abs(current.logEvidence)) {
      groups.set(evidence.correlationGroup, {
        logEvidence: signed,
        evidenceId: evidence.evidenceId,
        direction: evidence.direction
      });
    }
  }

  const contributions = [...groups.values()];
  const logOdds = logit(prior) + contributions.reduce((sum, item) => sum + item.logEvidence, 0);
  const probability = logistic(logOdds);
  const support = contributions.some(item => item.logEvidence > 0);
  const refute = contributions.some(item => item.logEvidence < 0);
  const status = support && refute ? 'CONFLICTING_EVIDENCE'
    : probability >= 0.5 ? 'SUPPORTS_HYPOTHESIS' : 'REFUTES_HYPOTHESIS';

  return {
    hypothesisId: options.hypothesisId || accepted[0].hypothesisId,
    status,
    probability,
    priorProbability: prior,
    independentCorrelationGroups: contributions.length,
    acceptedEvidenceIds: accepted.map(item => item.evidenceId),
    countedEvidenceIds: contributions.map(item => item.evidenceId),
    rejectedEvidence,
    limitations: [
      'Probability is conditional on the supplied prior and calibrated likelihood ratios.',
      'Correlation grouping is only as accurate as the source/correlation metadata.',
      'A posterior is not a verified fact, operational clearance, or autonomous command.'
    ]
  };
}

/** Return a deterministic, auditable fusion report for multiple hypotheses. */
export function fuseHypotheses(evidence = [], priors = {}, options = {}) {
  const ids = [...new Set((Array.isArray(evidence) ? evidence : [])
    .map(item => item?.hypothesisId).filter(Boolean))].sort();
  return ids.map(hypothesisId => fuseHypothesisEvidence(
    evidence.filter(item => item?.hypothesisId === hypothesisId),
    { ...options, hypothesisId, priorProbability: priors[hypothesisId] }
  ));
}
