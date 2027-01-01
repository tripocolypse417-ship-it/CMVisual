/**
 * Evidence-aware collaboration result reconciliation.
 *
 * This is a structural integrity gate, not a semantic truth detector.
 * It verifies assignment/result provenance and exposes disagreement. It never
 * declares a claim true, qualifies a model, or authorizes operational use.
 */
export const COLLABORATION_RECONCILIATION_VERSION = 'waveradar-collaboration-reconciliation-v1';
const isText = value => typeof value === 'string' && value.trim().length > 0;
const isSha256 = value => typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value);

function blocked(reason, errors = []) {
  return Object.freeze({
    version: COLLABORATION_RECONCILIATION_VERSION,
    status: 'BLOCKED',
    reason,
    errors: Object.freeze(errors),
    acceptedResultCount: 0,
    dispatchAuthorized: false,
    operationalEligible: false,
    modelQualified: false,
  });
}

function validateResult(result, assignment, taskId, reviewer) {
  const errors = [];
  if (!result || typeof result !== 'object' || Array.isArray(result)) return ['RESULT_REQUIRED'];
  if (result.taskId !== taskId) errors.push('RESULT_TASK_ID_MISMATCH');
  if (result.assignmentId !== assignment.assignmentId) errors.push('RESULT_ASSIGNMENT_ID_MISMATCH');
  if (result.providerId !== assignment.providerId) errors.push('RESULT_PROVIDER_ID_MISMATCH');
  if (!isText(result.runId)) errors.push('RESULT_RUN_ID_REQUIRED');
  if (!isSha256(result.modelDigest)) errors.push('MODEL_DIGEST_MISSING_OR_INVALID');
  if (!isSha256(result.resultDigest)) errors.push('RESULT_DIGEST_MISSING_OR_INVALID');
  if (!isText(result.modelId)) errors.push('MODEL_ID_REQUIRED');
  if (!Array.isArray(result.evidenceRefs) || result.evidenceRefs.length === 0 ||
      result.evidenceRefs.some(ref => !ref || typeof ref !== 'object' ||
        !isText(ref.kind) || !isText(ref.id))) errors.push('EVIDENCE_REFS_INVALID');
  if (reviewer && !['CONCUR', 'CHALLENGE', 'INCONCLUSIVE'].includes(result.verdict)) {
    errors.push('REVIEW_VERDICT_INVALID');
  }
  if (reviewer && !Array.isArray(result.findings)) errors.push('REVIEW_FINDINGS_REQUIRED');
  if (reviewer && result.verdict === 'CHALLENGE' && Array.isArray(result.findings) && result.findings.length === 0) {
    errors.push('CHALLENGE_REQUIRES_EVIDENCED_FINDINGS');
  }
  const severities = ['critical', 'high', 'medium', 'low', 'informational'];
  if (reviewer && Array.isArray(result.findings) && result.findings.some(finding =>
    !finding || typeof finding !== 'object' || !severities.includes(finding.severity) ||
    !isText(finding.description) || !Array.isArray(finding.evidenceRefs) || finding.evidenceRefs.length === 0 ||
    finding.evidenceRefs.some(ref => !ref || !isText(ref.kind) || !isText(ref.id))
  )) errors.push('REVIEW_FINDING_INVALID');
  return errors;
}

export function reconcileCollaborationResults({ plan, primaryResult, reviewerResults = [] } = {}) {
  if (!plan || plan.status !== 'PLAN_READY_FOR_OWNER_REVIEW' ||
      plan.dispatchAuthorized !== false || plan.operationalEligible !== false ||
      !isText(plan.taskId) || !Array.isArray(plan.assignments)) {
    return blocked('PLAN_NOT_VALID_FOR_RECONCILIATION', ['PLAN_INVALID_OR_UNSAFE']);
  }
  if (!Array.isArray(reviewerResults)) return blocked('REVIEW_RESULTS_INVALID', ['REVIEW_RESULTS_MUST_BE_ARRAY']);
  const primaryAssignments = plan.assignments.filter(item => item?.role === 'PRIMARY');
  const reviewerAssignments = plan.assignments.filter(item => item?.role === 'INDEPENDENT_REVIEW');
  if (primaryAssignments.length !== 1 || reviewerAssignments.length !== plan.assignments.length - 1 ||
      reviewerAssignments.length < 1) {
    return blocked('PLAN_ASSIGNMENTS_INVALID', ['PRIMARY_OR_REVIEWER_ASSIGNMENT_COUNT_INVALID']);
  }
  const assignmentIds = plan.assignments.map(item => item?.assignmentId);
  if (assignmentIds.some(id => !isText(id)) || new Set(assignmentIds).size !== assignmentIds.length ||
      plan.assignments.some(item => !isText(item?.providerId) || !isText(item?.adapterId))) {
    return blocked('PLAN_ASSIGNMENTS_INVALID', ['ASSIGNMENT_IDENTITIES_INVALID']);
  }
  const providerIds = plan.assignments.map(item => item?.providerId);
  if (providerIds.some(id => !isText(id)) || new Set(providerIds).size !== providerIds.length) {
    return blocked('PLAN_PROVIDER_INDEPENDENCE_INVALID', ['PROVIDER_ASSIGNMENTS_NOT_INDEPENDENT']);
  }

  const primaryAssignment = primaryAssignments[0];
  const primaryErrors = validateResult(primaryResult, primaryAssignment, plan.taskId, false);
  if (primaryErrors.length) return blocked('PRIMARY_RESULT_INVALID', primaryErrors);

  const byAssignment = new Map();
  for (const result of reviewerResults) {
    if (!result || !isText(result.assignmentId) || byAssignment.has(result.assignmentId)) {
      return blocked('REVIEW_RESULT_DUPLICATE_OR_UNIDENTIFIED', ['REVIEW_ASSIGNMENT_ID_DUPLICATE_OR_MISSING']);
    }
    byAssignment.set(result.assignmentId, result);
  }

  const expectedAssignmentIds = new Set(reviewerAssignments.map(item => item.assignmentId));
  if ([...byAssignment.keys()].some(id => !expectedAssignmentIds.has(id))) {
    return blocked('REVIEW_RESULT_UNASSIGNED', ['UNKNOWN_REVIEW_ASSIGNMENT_ID']);
  }
  const missing = [];
  const accepted = [];
  const errors = [];
  for (const assignment of reviewerAssignments) {
    const result = byAssignment.get(assignment.assignmentId);
    if (!result) {
      missing.push(assignment.assignmentId);
      continue;
    }
    const resultErrors = validateResult(result, assignment, plan.taskId, true);
    if (resultErrors.length) errors.push(...resultErrors.map(error => `${assignment.assignmentId}:${error}`));
    else accepted.push(Object.freeze({
      assignmentId: assignment.assignmentId,
      providerId: assignment.providerId,
      modelId: result.modelId,
      modelDigest: result.modelDigest,
      runId: result.runId,
      resultDigest: result.resultDigest,
      verdict: result.verdict,
      findings: Object.freeze(result.findings.map(finding => Object.freeze({
        severity: finding.severity,
        description: finding.description,
        evidenceRefs: Object.freeze(finding.evidenceRefs.map(ref => Object.freeze({ kind: ref.kind, id: ref.id }))),
      }))),
      evidenceRefs: Object.freeze(result.evidenceRefs.map(ref => Object.freeze({ kind: ref.kind, id: ref.id }))),
    }));
  }
  if (errors.length) return blocked('REVIEW_RESULT_INVALID', errors);
  if (missing.length) return Object.freeze({
    ...blocked('REVIEW_RESULTS_INCOMPLETE', ['REVIEW_RESULTS_MISSING']),
    status: 'INCOMPLETE',
    missingAssignments: Object.freeze(missing),
    acceptedResultCount: accepted.length + 1,
  });

  const challenged = accepted.filter(result => result.verdict === 'CHALLENGE');
  const inconclusive = accepted.filter(result => result.verdict === 'INCONCLUSIVE');
  const primary = Object.freeze({
    assignmentId: primaryAssignment.assignmentId,
    providerId: primaryAssignment.providerId,
    modelId: primaryResult.modelId,
    modelDigest: primaryResult.modelDigest,
    runId: primaryResult.runId,
    resultDigest: primaryResult.resultDigest,
    evidenceRefs: Object.freeze(primaryResult.evidenceRefs.map(ref => Object.freeze({ kind: ref.kind, id: ref.id }))),
  });
  const result = {
    version: COLLABORATION_RECONCILIATION_VERSION,
    status: challenged.length ? 'DISAGREEMENT_REQUIRES_HUMAN_REVIEW' :
      inconclusive.length ? 'INCONCLUSIVE_REQUIRES_HUMAN_REVIEW' : 'READY_FOR_HUMAN_REVIEW',
    reason: challenged.length ? 'INDEPENDENT_REVIEW_CHALLENGED_PRIMARY' :
      inconclusive.length ? 'INDEPENDENT_REVIEW_INCONCLUSIVE' : 'STRUCTURAL_REVIEW_COMPLETE',
    primary,
    reviewers: Object.freeze(accepted),
    acceptedResultCount: accepted.length + 1,
    challengedAssignments: Object.freeze(challenged.map(item => item.assignmentId)),
    inconclusiveAssignments: Object.freeze(inconclusive.map(item => item.assignmentId)),
    requiresHumanReview: true,
    providerDiversityVerified: true,
    independenceScope: 'PROVIDER_IDENTITY_ONLY',
    modelLineageIndependenceVerified: false,
    dispatchAuthorized: false,
    operationalEligible: false,
    modelQualified: false,
    semanticTruthEstablished: false,
  };
  return Object.freeze(result);
}
