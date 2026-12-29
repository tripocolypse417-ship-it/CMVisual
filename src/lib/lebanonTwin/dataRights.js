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

const ISO_UTC_TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/;

function parseStrictUtcTimestamp(value) {
  if (typeof value !== 'string') return null;
  const match = ISO_UTC_TIMESTAMP.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute, second, fraction = ''] = match;
  const parts = [year, month, day, hour, minute, second].map(Number);
  const [y, mo, d, h, mi, s] = parts;
  const milliseconds = Number(fraction.padEnd(3, '0') || 0);
  const parsed = Date.UTC(y, mo - 1, d, h, mi, s, milliseconds);
  const date = new Date(parsed);
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1
    || date.getUTCDate() !== d || date.getUTCHours() !== h
    || date.getUTCMinutes() !== mi || date.getUTCSeconds() !== s
    || date.getUTCMilliseconds() !== milliseconds) return null;
  return parsed;
}

function validTermsUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname)
      && !url.username && !url.password;
  } catch {
    return false;
  }
}

function deepFreeze(value, seen = new WeakSet()) {
  if (!value || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) deepFreeze(value[key], seen);
  return Object.freeze(value);
}

function cloneJsonValue(value, label) {
  try {
    return structuredClone(value);
  } catch {
    throw new TypeError(label + ' must contain structured-cloneable data.');
  }
}

export function evaluateLayerUse(metadata, use, now = Date.now()) {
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
  if (metadata.rights_state === 'LICENSE_REQUIRED') {
    return { allowed: false, reason: 'LICENSE_NOT_CONFIRMED', permission_field: permissionField };
  }
  if (metadata.rights_state === 'PUBLIC_VIEW_ONLY' && use !== 'transient') {
    return { allowed: false, reason: 'PUBLIC_VIEW_ONLY_BLOCKS_REUSE', permission_field: permissionField };
  }
  if (metadata.rights_state === 'APPROVED_WITH_CONDITIONS') {
    if (metadata.conditions_satisfied !== true || metadata.conditions_reviewed_at == null) {
      return { allowed: false, reason: 'CONDITIONAL_RIGHTS_REVIEW_REQUIRED', permission_field: permissionField };
    }
    const conditionsReviewedAt = parseStrictUtcTimestamp(metadata.conditions_reviewed_at);
    if (conditionsReviewedAt === null || conditionsReviewedAt > now) {
      return { allowed: false, reason: 'CONDITIONS_REVIEW_TIMESTAMP_INVALID', permission_field: permissionField };
    }
  }
  if (metadata[permissionField] !== true) {
    return { allowed: false, reason: 'EXPLICIT_PERMISSION_NOT_GRANTED', permission_field: permissionField };
  }
  if (!validTermsUrl(metadata.terms_url) || metadata.rights_reviewed_at == null) {
    return { allowed: false, reason: 'REVIEW_EVIDENCE_INCOMPLETE', permission_field: permissionField };
  }
  const reviewedAt = parseStrictUtcTimestamp(metadata.rights_reviewed_at);
  if (reviewedAt === null || reviewedAt > now) {
    return { allowed: false, reason: 'REVIEW_TIMESTAMP_INVALID', permission_field: permissionField };
  }
  if (metadata.rights_expiry != null) {
    const expiresAt = parseStrictUtcTimestamp(metadata.rights_expiry);
    if (expiresAt === null || expiresAt <= now) {
      return { allowed: false, reason: 'RIGHTS_REVIEW_EXPIRED_OR_INVALID', permission_field: permissionField };
    }
  }
  return { allowed: true, reason: 'EXPLICIT_PERMISSION_AND_REVIEW_PRESENT', permission_field: permissionField };
}

export function assertLayerUseAllowed(metadata, use, now = Date.now()) {
  const decision = evaluateLayerUse(metadata, use, now);
  if (!decision.allowed) {
    const error = new Error(`Layer use "${use}" denied: ${decision.reason}.`);
    error.code = decision.reason;
    error.decision = decision;
    throw error;
  }
  return decision;
}

/**
 * Return an isolated immutable package. Authorization is checked before
 * cloning, and neither the caller's objects nor nested package records can
 * be mutated after the decision is made.
 */
export function createRightsBoundLayerPackage(features, metadata, use = 'persistence', now = Date.now()) {
  assertLayerUseAllowed(metadata, use, now);
  if (!Array.isArray(features)) throw new TypeError('Layer features must be an array.');
  const featureCopy = cloneJsonValue(features, 'Layer features');
  const metadataCopy = cloneJsonValue({ ...metadata, authorized_use: use }, 'Layer metadata');
  return deepFreeze({ features: featureCopy, metadata: metadataCopy });
}
