import assert from 'node:assert/strict';
import { buildBuildingRegistry } from '../src/lib/lebanonTwin/buildingRegistry.js';

const polygon = {
  type: 'Polygon',
  coordinates: [[[-92.66, 37.64], [-92.65, 37.64], [-92.65, 37.65], [-92.66, 37.65], [-92.66, 37.64]]],
};
const feature = (id, overrides = {}) => ({
  type: 'Feature',
  id,
  geometry: structuredClone(polygon),
  properties: { source_id: id, source_version: 3, source_timestamp: '2026-12-28T00:00:00Z', building: 'yes', ...overrides },
});
const microsoft = {
  metadata: {
    source: 'Microsoft US Building Footprints',
    license: 'ODbL-1.0',
    rights_state: 'ODBL_REVIEW_REQUIRED',
    persistence_allowed: false,
    retrieved_at: '2026-12-29T00:00:00Z',
  },
  features: [feature('microsoft:101', { OBJECTID: 101 })],
};
const osm = {
  metadata: {
    source: 'OpenStreetMap',
    license: 'ODbL-1.0',
    rights_state: 'MIXED_SOURCE_RIGHTS_UNRESOLVED',
    persistence_allowed: false,
  },
  features: [feature('osm:way/101', { source_version: 7, name: 'Example' })],
};

const registry = buildBuildingRegistry([microsoft, osm]);
assert.equal(registry.counts.accepted_records, 2, 'different source identities are not merged');
assert.equal(registry.counts.duplicate_identities, 0);
assert.equal(registry.counts.transient_authorized_records, 0);
assert.equal(registry.counts.persistence_authorized_records, 0);
assert.equal(registry.counts.rights_blocked_records, 2);
assert.equal(registry.records[0].evidence_class, 'REFERENCE_DATA');
assert.equal(registry.records[0].validation_state, 'UNVERIFIED');
assert.equal(registry.records[0].attributes.height_m, null);
assert.equal(registry.records[0].attributes.occupancy, null);
assert.equal(registry.records[0].persistence_allowed, false);
assert.equal(registry.records[0].rights_decisions.transient.allowed, false);
assert.equal(registry.records[0].rights_decisions.persistence.allowed, false);
assert.equal(registry.records[0].rights_decisions.offline.allowed, false);
assert.equal(registry.records[0].rights_decisions.commercial.allowed, false);

const explicitlyApproved = buildBuildingRegistry([{
  metadata: {
    source: 'Authorized Municipal Test Feed',
    rights_state: 'APPROVED',
    terms_url: 'https://example.invalid/terms',
    rights_reviewed_at: '2026-12-28T00:00:00.000Z',
    transient_query_allowed: true,
    persistence_allowed: true,
    offline_cache_allowed: true,
    derivatives_allowed: true,
    redistribution_allowed: true,
    commercial_use_allowed: true,
  },
  features: [feature('approved:1')],
}]);
assert.equal(explicitlyApproved.records[0].rights_decisions.persistence.allowed, true);
assert.equal(explicitlyApproved.records[0].persistence_allowed, true);
assert.equal(explicitlyApproved.records[0].rights_decisions.commercial.allowed, true);
assert.equal(explicitlyApproved.counts.transient_authorized_records, 1);
assert.equal(explicitlyApproved.counts.persistence_authorized_records, 1);
assert.equal(explicitlyApproved.counts.rights_blocked_records, 0);
assert.equal(registry.storage_policy, 'IN_MEMORY_ONLY_NO_PERSISTENCE_OR_OFFLINE_CACHE');
assert.equal(registry.counts.geometry_validated, 0);
assert.equal(registry.counts.independently_validated, 0);
assert.ok(registry.records.every((record) => record.registry_id.includes(':')));
assert.ok(registry.records.every((record) => /^geometry-v1:[a-f0-9]{16}$/.test(record.geometry_version)));

const duplicate = buildBuildingRegistry([{
  metadata: { source: 'OpenStreetMap', rights_state: 'UNKNOWN' },
  features: [feature('way/9'), feature('way/9')],
}]);
assert.equal(duplicate.counts.accepted_records, 0);
assert.equal(duplicate.counts.duplicate_identities, 1);
assert.equal(duplicate.counts.quarantined_records, 2);
assert.ok(duplicate.quarantined.every((item) => item.reason === 'DUPLICATE_SOURCE_IDENTITY'));

const bad = buildBuildingRegistry([{
  metadata: { source: 'Test Source' },
  features: [
    { type: 'Feature', geometry: polygon, properties: {} },
    { type: 'Feature', id: 'point-1', geometry: { type: 'Point', coordinates: [-92.65, 37.65] }, properties: { source_id: 'point-1' } },
  ],
}]);
assert.equal(bad.counts.accepted_records, 0);
assert.equal(bad.quarantined[0].reason, 'SOURCE_ID_MISSING');
assert.equal(bad.quarantined[1].reason, 'FOOTPRINT_GEOMETRY_INVALID');

const mutableFeature = feature('way/immutable');
const immutableRegistry = buildBuildingRegistry([{
  metadata: { source: 'OpenStreetMap' },
  features: [mutableFeature],
}]);
mutableFeature.geometry.coordinates[0][0][0] = -1;
mutableFeature.properties.name = 'mutated';
assert.equal(immutableRegistry.records[0].geometry.coordinates[0][0][0], -92.66);
assert.equal(immutableRegistry.records[0].source_attributes.name, undefined);
assert.equal(Object.isFrozen(immutableRegistry.records), true);
assert.equal(Object.isFrozen(immutableRegistry.records[0].geometry.coordinates[0][0]), true);
assert.throws(() => { immutableRegistry.records[0].geometry.coordinates[0][0][0] = 0; }, TypeError);

assert.throws(() => buildBuildingRegistry({}), /must be an array/);
const missingFeatures = buildBuildingRegistry([{ metadata: { source: 'No features' } }]);
assert.equal(missingFeatures.quarantined[0].reason, 'SOURCE_METADATA_OR_FEATURES_INVALID');

console.log('Lebanon building registry tests: PASS');
