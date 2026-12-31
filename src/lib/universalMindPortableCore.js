/**
 * Universal Mind portable security and qualification kernel.
 *
 * Pure, dependency-free domain logic. This module is intentionally independent
 * of Base44, HTTP frameworks, databases, identity vendors, and model SDKs.
 * It is not an authentication implementation: callers must supply a verified
 * principal from a trusted identity adapter.
 */

export const PORTABLE_CORE_VERSION = 'universal-mind-portable-core-v1';
export const REGISTRY_POLICY_V3_1 = Object.freeze({
  phase_out_decision_rule: 'wilson_95_lower_bound >= phase_out_threshold',
  unqualified_output: 'DRAFT_ONLY_REQUIRES_REVIEW',
  store_model_digest: true,
  routing_rule_R007: Object.freeze({
    condition: 'model_digest_mismatch',
    action: 'REQUIRE_REQUALIFICATION',
  }),
});

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonEmpty = value => typeof value === 'string' && value.trim().length > 0;

/**
 * Bind an immutable owner principal at trusted bootstrap. Do not derive this
 * value from an invite, client-supplied role, or ordinary membership update.
 */
export function createOwnerBoundary(ownerPrincipalId) {
  if (!nonEmpty(ownerPrincipalId)) throw new TypeError('OWNER_PRINCIPAL_REQUIRED');
  const immutableOwner = ownerPrincipalId.trim();

  return Object.freeze({
    ownerPrincipalId: immutableOwner,
    authorize(principal, action, resource = {}) {
      if (!isObject(principal) || !nonEmpty(principal.id)) {
        return Object.freeze({ allowed: false, reason: 'VERIFIED_PRINCIPAL_REQUIRED' });
      }
      if (!nonEmpty(action)) {
        return Object.freeze({ allowed: false, reason: 'ACTION_REQUIRED' });
      }
      if (principal.id === immutableOwner) {
        return Object.freeze({ allowed: true, reason: 'OWNER_PRINCIPAL_MATCH' });
      }
      if (resource.sensitivity === 'owner_private' ||
          resource.kind === 'provider_secret' ||
          resource.kind === 'signing_key' ||
          resource.kind === 'billing') {
        return Object.freeze({ allowed: false, reason: 'OWNER_PRIVATE_RESOURCE' });
      }
      const grants = Array.isArray(principal.grants) ? principal.grants : [];
      const grant = grants.find(item => isObject(item) &&
        item.action === action &&
        item.resourceId === resource.id &&
        item.workspaceId === resource.workspaceId);
      if (!grant || grant.approved !== true) {
        return Object.freeze({ allowed: false, reason: 'DEFAULT_DENY_NO_EXACT_APPROVED_GRANT' });
      }
      return Object.freeze({ allowed: true, reason: 'EXACT_SCOPED_GRANT' });
    },
  });
}

/** R007: a changed or absent model digest can never inherit prior qualification. */
export function evaluateModelQualification({
  expectedModelDigest,
  observedModelDigest,
  qualificationStatus,
} = {}) {
  if (!nonEmpty(expectedModelDigest) || !nonEmpty(observedModelDigest)) {
    return Object.freeze({
      status: 'BLOCKED',
      action: 'REQUIRE_REQUALIFICATION',
      reason: 'MODEL_DIGEST_REQUIRED',
      qualified: false,
    });
  }
  if (expectedModelDigest !== observedModelDigest) {
    return Object.freeze({
      status: 'BLOCKED',
      action: REGISTRY_POLICY_V3_1.routing_rule_R007.action,
      reason: 'MODEL_DIGEST_MISMATCH',
      qualified: false,
    });
  }
  if (qualificationStatus !== 'QUALIFIED') {
    return Object.freeze({
      status: 'BLOCKED',
      action: 'REQUIRE_REQUALIFICATION',
      reason: 'MODEL_NOT_QUALIFIED',
      qualified: false,
    });
  }
  return Object.freeze({
    status: 'PASS',
    action: 'ALLOW_QUALIFIED_POLICY_EVALUATION',
    reason: 'MODEL_DIGEST_AND_QUALIFICATION_MATCH',
    qualified: true,
  });
}

/** V3.1: unqualified model output is never operationally eligible. */
export function classifyModelOutput({ qualificationStatus, output } = {}) {
  if (!nonEmpty(output)) {
    return Object.freeze({ status: 'BLOCKED', disposition: 'REJECT_EMPTY_OUTPUT', reviewRequired: true });
  }
  if (qualificationStatus !== 'QUALIFIED') {
    return Object.freeze({
      status: 'DRAFT_ONLY',
      disposition: REGISTRY_POLICY_V3_1.unqualified_output,
      reviewRequired: true,
      operationalEligible: false,
    });
  }
  return Object.freeze({
    status: 'QUALIFIED_OUTPUT_REQUIRES_TASK_POLICY',
    disposition: 'NOT_AUTOMATICALLY_OPERATIONAL',
    reviewRequired: true,
    operationalEligible: false,
  });
}

/** One-sided 95% Wilson lower confidence bound for a binomial proportion. */
export function wilsonLowerBound95(successes, trials) {
  if (!Number.isInteger(successes) || !Number.isInteger(trials) ||
      trials < 1 || successes < 0 || successes > trials) {
    throw new RangeError('BINOMIAL_COUNTS_INVALID');
  }
  const z = 1.959963984540054;
  const p = successes / trials;
  const z2 = z * z;
  const denominator = 1 + z2 / trials;
  const center = p + z2 / (2 * trials);
  const margin = z * Math.sqrt((p * (1 - p) / trials) + (z2 / (4 * trials * trials)));
  return Math.max(0, (center - margin) / denominator);
}

/**
 * V3.1 phase-out gate. A point estimate is insufficient; the Wilson lower
 * bound must meet the owner-configured threshold. This is a decision input,
 * never an automatic provider removal or routing change.
 */
export function evaluateProviderPhaseOut({ successes, trials, phaseOutThreshold } = {}) {
  if (typeof phaseOutThreshold !== 'number' || !Number.isFinite(phaseOutThreshold) ||
      phaseOutThreshold < 0 || phaseOutThreshold > 1) {
    return Object.freeze({ status: 'BLOCKED', eligible: false, reason: 'PHASE_OUT_THRESHOLD_INVALID' });
  }
  let lowerBound;
  try {
    lowerBound = wilsonLowerBound95(successes, trials);
  } catch {
    return Object.freeze({ status: 'BLOCKED', eligible: false, reason: 'BINOMIAL_COUNTS_INVALID' });
  }
  const eligible = lowerBound >= phaseOutThreshold;
  return Object.freeze({
    status: eligible ? 'ELIGIBLE_FOR_OWNER_REVIEW' : 'NOT_ELIGIBLE',
    eligible,
    lowerBound95: lowerBound,
    phaseOutThreshold,
    decisionRule: REGISTRY_POLICY_V3_1.phase_out_decision_rule,
    automaticPhaseOutAllowed: false,
  });
}

/** Clone JSON-compatible data and freeze every nested object/array. */
function cloneAndFreezeJson(value, seen = new WeakSet()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'object' || seen.has(value)) {
    throw new TypeError('EVENT_PAYLOAD_MUST_BE acyclic_JSON_DATA');
  }
  seen.add(value);
  let copy;
  if (Array.isArray(value)) {
    copy = value.map(item => cloneAndFreezeJson(item, seen));
  } else {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError('EVENT_PAYLOAD_OBJECT_TYPE_INVALID');
    }
    copy = {};
    for (const [key, item] of Object.entries(value)) {
      if (['__proto__', 'prototype', 'constructor'].includes(key)) {
        throw new TypeError('EVENT_PAYLOAD_KEY_INVALID');
      }
      Object.defineProperty(copy, key, {
        value: cloneAndFreezeJson(item, seen),
        enumerable: true,
        writable: false,
        configurable: false,
      });
    }
  }
  seen.delete(value);
  return Object.freeze(copy);
}

/** Minimal append-only event envelope; persistence, signatures and chain checks are adapters. */
export function createPortableEvent(event) {
  if (!isObject(event)) throw new TypeError('EVENT_MUST_BE_OBJECT');
  const required = ['eventId', 'eventType', 'actorPrincipalId', 'occurredAt', 'aggregateType', 'aggregateId'];
  for (const field of required) {
    if (!nonEmpty(event[field])) throw new TypeError(`EVENT_${field.toUpperCase()}_REQUIRED`);
  }
  if (!Number.isFinite(Date.parse(event.occurredAt))) throw new TypeError('EVENT_TIMESTAMP_INVALID');
  if (event.previousEventId != null && !nonEmpty(event.previousEventId)) {
    throw new TypeError('PREVIOUS_EVENT_ID_INVALID');
  }
  const evidenceRefs = event.evidenceRefs ?? [];
  if (!Array.isArray(evidenceRefs) || evidenceRefs.some(ref => !nonEmpty(ref))) {
    throw new TypeError('EVENT_EVIDENCE_REFS_INVALID');
  }
  const payload = event.payload ?? {};
  if (!isObject(payload)) throw new TypeError('EVENT_PAYLOAD_MUST_BE_OBJECT');
  return Object.freeze({
    protocol: PORTABLE_CORE_VERSION,
    eventId: event.eventId.trim(),
    eventType: event.eventType.trim(),
    actorPrincipalId: event.actorPrincipalId.trim(),
    occurredAt: new Date(event.occurredAt).toISOString(),
    aggregateType: event.aggregateType.trim(),
    aggregateId: event.aggregateId.trim(),
    previousEventId: event.previousEventId?.trim() ?? null,
    payload: cloneAndFreezeJson(payload),
    evidenceRefs: Object.freeze(evidenceRefs.map(ref => ref.trim())),
  });
}
