/**
 * Deterministic, provider-neutral collaboration planning.
 *
 * This module plans independent review assignments from adapters that have
 * already passed routing policy. It never invokes providers, grants dispatch
 * authority, or marks model output operationally eligible.
 */
import { evaluateRoutingPolicy } from './universalMindRoutingPolicy.js';

export const COLLABORATION_PLAN_VERSION = 'waveradar-collaboration-plan-v1';

const isText = value => typeof value === 'string' && value.trim().length > 0;

export function createCollaborationPlan({
  task,
  adapters = [],
  primaryProviderId,
  minIndependentReviewers = 1,
  maxIndependentReviewers = 2,
  requireReviewerStructuredOutput = true,
} = {}) {
  const errors = [];
  if (!task || typeof task !== 'object' || Array.isArray(task)) errors.push('TASK_REQUIRED');
  if (!isText(primaryProviderId)) errors.push('PRIMARY_PROVIDER_REQUIRED');
  if (!Array.isArray(adapters)) errors.push('ADAPTERS_MUST_BE_ARRAY');
  if (!Number.isInteger(minIndependentReviewers) || minIndependentReviewers < 1 || minIndependentReviewers > 5) {
    errors.push('MIN_REVIEWERS_OUT_OF_RANGE');
  }
  if (!Number.isInteger(maxIndependentReviewers) || maxIndependentReviewers < 1 || maxIndependentReviewers > 5 ||
      (Number.isInteger(minIndependentReviewers) && maxIndependentReviewers < minIndependentReviewers)) {
    errors.push('MAX_REVIEWERS_OUT_OF_RANGE');
  }
  if (errors.length) return Object.freeze({
    version: COLLABORATION_PLAN_VERSION,
    status: 'BLOCKED',
    reason: 'INVALID_PLAN_INPUT',
    errors: Object.freeze(errors),
    assignments: Object.freeze([]),
    dispatchAuthorized: false,
    operationalEligible: false,
  });

  const routing = evaluateRoutingPolicy(task, adapters);
  if (!routing.allowed) return Object.freeze({
    version: COLLABORATION_PLAN_VERSION,
    status: 'BLOCKED',
    reason: 'NO_ROUTABLE_PROVIDERS',
    errors: Object.freeze(routing.errors || []),
    rejected: routing.rejected || Object.freeze([]),
    assignments: Object.freeze([]),
    dispatchAuthorized: false,
    operationalEligible: false,
  });

  const byProvider = new Map();
  const orderedCandidates = [...routing.candidates].sort((a, b) =>
    b.capabilities.length - a.capabilities.length || a.providerId.localeCompare(b.providerId) ||
    a.adapterId.localeCompare(b.adapterId)
  );
  for (const candidate of orderedCandidates) {
    if (!byProvider.has(candidate.providerId)) byProvider.set(candidate.providerId, candidate);
  }
  const primary = byProvider.get(primaryProviderId);
  if (!primary) return Object.freeze({
    version: COLLABORATION_PLAN_VERSION,
    status: 'BLOCKED',
    reason: 'PRIMARY_PROVIDER_NOT_ELIGIBLE',
    errors: Object.freeze([]),
    rejected: routing.rejected || Object.freeze([]),
    assignments: Object.freeze([]),
    dispatchAuthorized: false,
    operationalEligible: false,
  });

  const reviewers = [...byProvider.values()].sort((a, b) => a.providerId.localeCompare(b.providerId)).filter(candidate =>
    candidate.providerId !== primaryProviderId &&
    (!requireReviewerStructuredOutput || candidate.capabilities.includes('structured_output'))
  ).slice(0, maxIndependentReviewers);

  if (reviewers.length < minIndependentReviewers) return Object.freeze({
    version: COLLABORATION_PLAN_VERSION,
    status: 'BLOCKED',
    reason: 'INSUFFICIENT_INDEPENDENT_REVIEWERS',
    errors: Object.freeze([]),
    requiredIndependentReviewers: minIndependentReviewers,
    availableIndependentReviewers: reviewers.length,
    rejected: routing.rejected || Object.freeze([]),
    assignments: Object.freeze([]),
    dispatchAuthorized: false,
    operationalEligible: false,
  });

  const assignments = [
    Object.freeze({
      assignmentId: `${task.taskId}:primary`,
      role: 'PRIMARY',
      providerId: primary.providerId,
      adapterId: primary.adapterId,
      modelId: primary.modelId,
      objective: 'Produce the initial answer with explicit assumptions, evidence, uncertainty, and limitations.',
    }),
    ...reviewers.map((reviewer, index) => Object.freeze({
      assignmentId: `${task.taskId}:review:${index + 1}`,
      role: 'INDEPENDENT_REVIEW',
      providerId: reviewer.providerId,
      adapterId: reviewer.adapterId,
      modelId: reviewer.modelId,
      objective: 'Independently identify factual errors, missing evidence, alternative explanations, and safety or policy violations without relying on the primary model conclusion.',
    })),
  ];

  return Object.freeze({
    version: COLLABORATION_PLAN_VERSION,
    status: 'PLAN_READY_FOR_OWNER_REVIEW',
    reason: 'INDEPENDENT_PROVIDER_ASSIGNMENTS_PLANNED',
    taskId: task.taskId,
    assignments: Object.freeze(assignments),
    independentReviewerCount: reviewers.length,
    independenceScope: 'PROVIDER_IDENTITY_ONLY',
    modelLineageIndependenceVerified: false,
    rejected: routing.rejected || Object.freeze([]),
    dispatchAuthorized: false,
    requiresOwnerDispatchApproval: true,
    operationalEligible: false,
  });
}
