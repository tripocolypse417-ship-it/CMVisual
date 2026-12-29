import assert from 'node:assert/strict';
import {
  assertLayerUseAllowed,
  createRightsBoundLayerPackage,
  evaluateLayerUse,
} from '../src/lib/lebanonTwin/dataRights.js';

const approved = {
  rights_state: 'APPROVED_WITH_CONDITIONS',
  rights_reviewed_at: '2026-12-29T00:00:00.000Z',
  terms_url: 'https://example.invalid/terms',
  transient_query_allowed: true,
  persistence_allowed: true,
  offline_cache_allowed: false,
  derivatives_allowed: true,
  redistribution_allowed: false,
  commercial_use_allowed: false,
};

assert.equal(evaluateLayerUse(approved, 'transient').allowed, true);
assert.equal(evaluateLayerUse(approved, 'persistence').allowed, true);
assert.equal(evaluateLayerUse(approved, 'offline').allowed, false);
assert.equal(evaluateLayerUse(approved, 'commercial').allowed, false);
assert.equal(evaluateLayerUse(null, 'persistence').reason, 'MISSING_RIGHTS_METADATA');
assert.equal(evaluateLayerUse({ ...approved, rights_state: 'UNKNOWN' }, 'persistence').allowed, false);
assert.equal(evaluateLayerUse({ ...approved, rights_state: 'RESTRICTED' }, 'transient').allowed, false);
assert.equal(evaluateLayerUse({ ...approved, rights_state: 'UNRESOLVED' }, 'persistence').allowed, false);
assert.equal(evaluateLayerUse({ ...approved, persistence_allowed: 'true' }, 'persistence').allowed, false);
assert.equal(evaluateLayerUse({ ...approved, terms_url: null }, 'persistence').reason, 'REVIEW_EVIDENCE_INCOMPLETE');
assert.equal(evaluateLayerUse({ ...approved, rights_reviewed_at: null }, 'persistence').reason, 'REVIEW_EVIDENCE_INCOMPLETE');
assert.equal(evaluateLayerUse({ ...approved, rights_reviewed_at: 'not-a-date' }, 'persistence').reason, 'REVIEW_TIMESTAMP_INVALID');
assert.equal(evaluateLayerUse({ ...approved, rights_reviewed_at: '2999-01-01T00:00:00.000Z' }, 'persistence').reason, 'REVIEW_TIMESTAMP_INVALID');
assert.equal(evaluateLayerUse({ ...approved, rights_expiry: '2000-01-01T00:00:00.000Z' }, 'persistence').reason, 'RIGHTS_REVIEW_EXPIRED_OR_INVALID');
assert.equal(evaluateLayerUse(approved, 'unknown-use').reason, 'UNSUPPORTED_USE');
assert.throws(() => assertLayerUseAllowed({ ...approved, persistence_allowed: false }, 'persistence'), /EXPLICIT_PERMISSION_NOT_GRANTED/);
assert.throws(() => createRightsBoundLayerPackage([{ id: 1 }], { rights_state: 'UNKNOWN' }), /RIGHTS_STATE_BLOCKS_USE/);
assert.throws(() => createRightsBoundLayerPackage([{ id: 1 }], { ...approved, persistence_allowed: false }), /EXPLICIT_PERMISSION_NOT_GRANTED/);

const packageResult = createRightsBoundLayerPackage([{ id: 1 }], approved, 'persistence');
assert.equal(packageResult.features.length, 1);
assert.equal(packageResult.metadata.authorized_use, 'persistence');
assert.equal(Object.isFrozen(packageResult), true);
assert.equal(Object.isFrozen(packageResult.metadata), true);

console.log('Lebanon data-rights gates: PASS');
