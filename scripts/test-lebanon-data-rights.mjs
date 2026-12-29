import assert from 'node:assert/strict';
import {
  assertLayerUseAllowed,
  createRightsBoundLayerPackage,
  evaluateLayerUse,
} from '../src/lib/lebanonTwin/dataRights.js';

const NOW = Date.parse('2026-12-29T12:00:00.000Z');
const approved = {
  rights_state: 'APPROVED_WITH_CONDITIONS',
  conditions_satisfied: true,
  conditions_reviewed_at: '2026-12-29T00:00:00.000Z',
  rights_reviewed_at: '2026-12-29T00:00:00.000Z',
  terms_url: 'https://example.invalid/terms',
  transient_query_allowed: true,
  persistence_allowed: true,
  offline_cache_allowed: false,
  derivatives_allowed: true,
  redistribution_allowed: false,
  commercial_use_allowed: false,
};

assert.equal(evaluateLayerUse(approved, 'transient', NOW).allowed, true);
assert.equal(evaluateLayerUse(approved, 'persistence', NOW).allowed, true);
assert.equal(evaluateLayerUse(approved, 'offline', NOW).allowed, false);
assert.equal(evaluateLayerUse(approved, 'commercial', NOW).allowed, false);
assert.equal(evaluateLayerUse(null, 'persistence', NOW).reason, 'MISSING_RIGHTS_METADATA');
assert.equal(evaluateLayerUse({ ...approved, rights_state: 'UNKNOWN' }, 'persistence', NOW).allowed, false);
assert.equal(evaluateLayerUse({ ...approved, rights_state: 'RESTRICTED' }, 'transient', NOW).allowed, false);
assert.equal(evaluateLayerUse({ ...approved, rights_state: 'LICENSE_REQUIRED' }, 'transient', NOW).reason, 'LICENSE_NOT_CONFIRMED');
assert.equal(evaluateLayerUse({ ...approved, rights_state: 'PUBLIC_VIEW_ONLY' }, 'transient', NOW).allowed, true);
assert.equal(evaluateLayerUse({ ...approved, rights_state: 'PUBLIC_VIEW_ONLY' }, 'persistence', NOW).reason, 'PUBLIC_VIEW_ONLY_BLOCKS_REUSE');
assert.equal(evaluateLayerUse({ ...approved, rights_state: 'UNRESOLVED' }, 'persistence', NOW).allowed, false);
assert.equal(evaluateLayerUse({ ...approved, conditions_satisfied: false }, 'persistence', NOW).reason, 'CONDITIONAL_RIGHTS_REVIEW_REQUIRED');
assert.equal(evaluateLayerUse({ ...approved, conditions_satisfied: true, conditions_reviewed_at: '2999-01-01T00:00:00.000Z' }, 'persistence', NOW).reason, 'CONDITIONS_REVIEW_TIMESTAMP_INVALID');
assert.equal(evaluateLayerUse({ ...approved, conditions_satisfied: true, conditions_reviewed_at: '2026-12-28T00:00:00.000Z' }, 'persistence', NOW).allowed, true);
assert.equal(evaluateLayerUse({ ...approved, persistence_allowed: 'true' }, 'persistence', NOW).allowed, false);
assert.equal(evaluateLayerUse({ ...approved, terms_url: null }, 'persistence', NOW).reason, 'REVIEW_EVIDENCE_INCOMPLETE');
assert.equal(evaluateLayerUse({ ...approved, terms_url: 'http://example.invalid/terms' }, 'persistence', NOW).reason, 'REVIEW_EVIDENCE_INCOMPLETE');
assert.equal(evaluateLayerUse({ ...approved, terms_url: 'https://user:pass@example.invalid/terms' }, 'persistence', NOW).reason, 'REVIEW_EVIDENCE_INCOMPLETE');
assert.equal(evaluateLayerUse({ ...approved, rights_reviewed_at: null }, 'persistence', NOW).reason, 'REVIEW_EVIDENCE_INCOMPLETE');
assert.equal(evaluateLayerUse({ ...approved, rights_reviewed_at: 'not-a-date' }, 'persistence', NOW).reason, 'REVIEW_TIMESTAMP_INVALID');
assert.equal(evaluateLayerUse({ ...approved, rights_reviewed_at: '2026-02-30T00:00:00.000Z' }, 'persistence', NOW).reason, 'REVIEW_TIMESTAMP_INVALID');
assert.equal(evaluateLayerUse({ ...approved, rights_reviewed_at: '2999-01-01T00:00:00.000Z' }, 'persistence', NOW).reason, 'REVIEW_TIMESTAMP_INVALID');
assert.equal(evaluateLayerUse({ ...approved, rights_expiry: '2000-01-01T00:00:00.000Z' }, 'persistence', NOW).reason, 'RIGHTS_REVIEW_EXPIRED_OR_INVALID');
assert.equal(evaluateLayerUse({ ...approved, rights_expiry: '2026-02-30T00:00:00.000Z' }, 'persistence', NOW).reason, 'RIGHTS_REVIEW_EXPIRED_OR_INVALID');
assert.equal(evaluateLayerUse({ ...approved, rights_expiry: '2027-01-01T00:00:00.000Z' }, 'persistence', NOW).allowed, true);
assert.equal(evaluateLayerUse(approved, 'unknown-use', NOW).reason, 'UNSUPPORTED_USE');
assert.throws(() => assertLayerUseAllowed({ ...approved, persistence_allowed: false }, 'persistence', NOW), /EXPLICIT_PERMISSION_NOT_GRANTED/);
assert.throws(() => createRightsBoundLayerPackage([{ id: 1 }], { rights_state: 'UNKNOWN' }, 'persistence', NOW), /RIGHTS_STATE_BLOCKS_USE/);
assert.throws(() => createRightsBoundLayerPackage([{ id: 1 }], { ...approved, persistence_allowed: false }, 'persistence', NOW), /EXPLICIT_PERMISSION_NOT_GRANTED/);

const sourceFeatures = [{ id: 1, properties: { nested: { label: 'original' } } }];
const packageResult = createRightsBoundLayerPackage(sourceFeatures, approved, 'persistence', NOW);
assert.equal(packageResult.features.length, 1);
assert.equal(packageResult.metadata.authorized_use, 'persistence');
assert.equal(Object.isFrozen(packageResult), true);
assert.equal(Object.isFrozen(packageResult.features), true);
assert.equal(Object.isFrozen(packageResult.features[0]), true);
assert.equal(Object.isFrozen(packageResult.features[0].properties.nested), true);
assert.equal(Object.isFrozen(packageResult.metadata), true);
sourceFeatures[0].properties.nested.label = 'changed outside';
assert.equal(packageResult.features[0].properties.nested.label, 'original');
assert.throws(() => { packageResult.features[0].properties.nested.label = 'tampered'; }, TypeError);

console.log('Lebanon data-rights gates: PASS');
