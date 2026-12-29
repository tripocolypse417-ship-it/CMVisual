/**
 * Fail-closed authorization for Lebanon digital-twin dataset handling.
 *
 * Public reachability, attribution, and a source label do not authorize
 * persistence, offline caching, derivative databases, redistribution, or
 * commercial use. Each intended use needs its own explicit permission.
 */
const RIGHTS_STATES = new Set([
  'APPROVED',
  'APPROVED_WITH_CONDITIONS',
  'PUBLIC_VIEW_ONLY',
  'LICENSE_REQUIRED',
  'RESTRICTED',
  'UNKNOWN',
]);

const USE_PERMISSION = Object.freeze({
  transient: 'transient_query_allowed',
  persistence: 'persistence_allowed',
  offline: 'offline_cache_allowed',
  derivative: 'derivatives_allowed',
  redistribution: 'redistribution_allowed',
  commercial: 'commercial_use_allowed',
});

export function evaluateLayerUse(metadata, use) {
  const permissionField = USE_PERMISSION[use];
  if (!permissionField) {
    return { allowed: false, reason: 'UNSUPPORTED_USE', permission_field: null };
  }
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return { allowed: false, reason: 'MISSING_RIGHTS_METADATA', permission_field: permissionField };
  }
  if (!RIGHTS_STATES.has(metadata.rights_state)) {
    return { allowed: false, reason: 'UNKNOWN_OR_INVALID_RIGHTS_STATE', permission_field: permissionField };
  }
  if (metadata.rights_state === 'RESTRICTED' || metadata.rights_state === 'UNKNOWN') {
    return { allowed: false, reason: 'RIGHTS_STATE_BLOCKS_USE', permission_field: permissionField };
  }
  if (metadata[permissionField] !== true) {
    return { allowed: false, reason: 'EXPLICIT_PERMISSION_NOT_GRANTED', permission_field: permissionField };
  }
  if (metadata.rights_reviewed_at == null || metadata.terms_url == null || metadata.terms_url === '') {
    return { allowed: false, reason: 'REVIEW_EVIDENCE_INCOMPLETE', permission_field: permissionField };
  }
  if (metadata.rights_expiry != null) {
    const expiry = Date.parse(metadata.rights_expiry);
    if (!Number.isFinite(expiry) || expiry <= Date.now()) {
      return { allowed: false, reason: 'RIGHTS_REVIEW_EXPIRED_OR_INVALID', permission_field: permissionField };
    }
  }
  return { allowed: true, reason: 'EXPLICIT_PERMISSION_AND_REVIEW_PRESENT', permission_field: permissionField };
}

export function assertLayerUseAllowed(metadata, use) {
  const decision = evaluateLayerUse(metadata, use);
  if (!decision.allowed) {
    const error = new Error(`Layer use "${use}" denied: ${decision.reason}.`);
    error.code = decision.reason;
    error.decision = decision;
    throw error;
  }
  return decision;
}

export function createRightsBoundLayerPackage(features, metadata, use = 'persistence') {
  assertLayerUseAllowed(metadata, use);
  if (!Array.isArray(features)) throw new TypeError('Layer features must be an array.');
  return Object.freeze({
    features: features.slice(),
    metadata: Object.freeze({ ...metadata, authorized_use: use }),
  });
}
