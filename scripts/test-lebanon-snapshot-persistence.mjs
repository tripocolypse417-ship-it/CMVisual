import assert from 'node:assert/strict';
import { buildPersistableLebanonSnapshot, canExportLebanonSnapshot } from '../src/lib/lebanonTwin/snapshotPersistence.js';
import { fetchLebanonUsgsLidarCoverage } from '../src/lib/lebanonTwin/geo.js';

const capturedAt = '2026-12-29T12:00:00.000Z';
const approvedMetadata = {
  source: 'USGS 3DEP coverage index',
  source_id: 'usgs-3dep-index',
  source_url: 'https://www.usgs.gov/3d-elevation-program',
  license: 'Public domain',
  rights_state: 'APPROVED',
  persistence_allowed: true,
  offline_cache_allowed: true,
  derivatives_allowed: true,
  redistribution_allowed: true,
  commercial_use_allowed: true,
  terms_url: 'https://www.usgs.gov/3d-elevation-program/about-3dep-products-services',
  rights_reviewed_at: '2026-12-29T00:00:00.000Z',
  rights_expiry: null,
  rights_review_reference: 'USGS 3DEP terms review',
};
const approved = buildPersistableLebanonSnapshot({
  layers: {
    usgsDem: { metadata: approvedMetadata, features: [{ id: 'tile-1', type: 'Feature', properties: {}, geometry: null }] },
    cityRoads: { metadata: { source: 'City roads', rights_state: 'UNRESOLVED' }, features: [{ id: 'road-1' }] },
  },
  capturedAt,
  now: Date.parse('2026-12-29T12:00:00.000Z'),
});
assert.equal(approved.persistence_allowed, true);
assert.equal(approved.offline_cache_allowed, true);
assert.equal(approved.feature_count, 1);
assert.equal(approved.authorized_layers.length, 1);
assert.equal(approved.authorized_layers[0].layer_key, 'usgsDem');
assert.equal(approved.authorized_layers[0].metadata.authorized_use, 'persistence');
assert.equal(approved.authorized_layers[0].metadata.offline_cache_authorized, true);
assert.notEqual(approved.source_manifest[0], approved.authorized_layers[0].metadata);
assert.deepEqual(approved.source_manifest[0], approved.authorized_layers[0].metadata);
assert.equal(approved.blocked_layers.length, 1);
assert.equal(JSON.stringify(approved).includes('road-1'), false);
assert.equal(approved.operational_eligibility, false);
assert.equal(canExportLebanonSnapshot(approved, Date.parse('2026-12-29T12:00:00.000Z')).allowed, true);
const nonRedistributable = buildPersistableLebanonSnapshot({
  layers: {
    licensed: {
      metadata: { ...approvedMetadata, redistribution_allowed: false },
      features: [{ id: 'licensed-1' }],
    },
  },
  capturedAt,
  now: Date.parse('2026-12-29T12:00:00.000Z'),
});
assert.equal(nonRedistributable.persistence_allowed, true);
assert.equal(canExportLebanonSnapshot(nonRedistributable, Date.parse('2026-12-29T12:00:00.000Z')).allowed, false);
assert.equal(Object.isFrozen(approved), true);

const boundaryGeometry = {
  type: 'Polygon',
  coordinates: [[[-92.67, 37.67], [-92.65, 37.67], [-92.65, 37.69], [-92.67, 37.69], [-92.67, 37.67]]],
};
const usgsCoverage = await fetchLebanonUsgsLidarCoverage(boundaryGeometry, {
  now: () => capturedAt,
  fetchImpl: async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      type: 'FeatureCollection',
      features: [{ type: 'Feature', id: 'usgs-coverage-1', properties: {}, geometry: null }],
    }),
  }),
});
const usgsSnapshot = buildPersistableLebanonSnapshot({
  layers: { lidar: usgsCoverage },
  capturedAt,
  now: Date.parse(capturedAt),
});
assert.equal(usgsSnapshot.persistence_allowed, true);
assert.equal(usgsSnapshot.authorized_layers[0].metadata.source_id, 'usgs:3dep:8');
assert.equal(usgsSnapshot.authorized_layers[0].metadata.authorized_uses.includes('offline'), true);

const conditional = buildPersistableLebanonSnapshot({
  layers: {
    conditional: {
      metadata: {
        ...approvedMetadata,
        rights_state: 'APPROVED_WITH_CONDITIONS',
        conditions_satisfied: true,
        conditions_reviewed_at: '2026-12-29T11:00:00.000Z',
      },
      features: [{ id: 'conditional-1' }],
    },
  },
  capturedAt,
  now: Date.parse('2026-12-29T12:00:00.000Z'),
});
assert.equal(conditional.persistence_allowed, true);

const conditionalBlocked = buildPersistableLebanonSnapshot({
  layers: {
    conditional: {
      metadata: {
        ...approvedMetadata,
        rights_state: 'APPROVED_WITH_CONDITIONS',
        conditions_satisfied: false,
      },
      features: [{ id: 'must-not-persist' }],
    },
  },
  capturedAt,
  now: Date.parse('2026-12-29T12:00:00.000Z'),
});
assert.equal(conditionalBlocked.persistence_allowed, false);
assert.equal(JSON.stringify(conditionalBlocked).includes('must-not-persist'), false);

const noneAuthorized = buildPersistableLebanonSnapshot({
  layers: { unknown: { metadata: { rights_state: 'UNKNOWN' }, features: [{ id: 'private-1' }] } },
  capturedAt,
  now: Date.parse('2026-12-29T12:00:00.000Z'),
});
assert.equal(noneAuthorized.persistence_allowed, false);
assert.equal(noneAuthorized.authorized_layers.length, 0);
assert.equal(JSON.stringify(noneAuthorized).includes('private-1'), false);

assert.throws(() => buildPersistableLebanonSnapshot({ layers: [], capturedAt }), /LAYERS_MUST_BE_OBJECT/);
assert.throws(() => buildPersistableLebanonSnapshot({ layers: {}, capturedAt: '2026-12-29' }), /CANONICAL_UTC/);
console.log('Lebanon rights-gated snapshot persistence tests: PASS');
