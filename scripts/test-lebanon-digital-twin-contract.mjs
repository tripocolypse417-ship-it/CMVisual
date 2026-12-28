import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CITY_GIS, arcgisFeatureQueryUrl, buildAddressWhereClause, normalizeFeature,
  normalizeFeatureCollection, normalizeOsmBuildings, safeAddressFields,
  safeRoadFields, safeHydrantFields, TWIN_METHOD_VERSION, isCurrentBuildingRequest, getBuildingFetchDelay,
} from '../src/lib/lebanonDigitalTwin.js';
import { buildLebanonWorldModelSnapshot } from '../src/lib/lebanonTwinWorldModelAdapter.js';

assert.equal(isCurrentBuildingRequest(4, 4, 16), true);
assert.equal(isCurrentBuildingRequest(4, 5, 16), false, 'Superseded viewport responses must be discarded.');
assert.equal(isCurrentBuildingRequest(4, 4, 14), false, 'Responses below the building zoom threshold must be discarded.');
assert.equal(isCurrentBuildingRequest(4, 4, Number.NaN), false, 'Invalid zoom values must not authorize rendering.');
assert.equal(getBuildingFetchDelay(1000, 2000), 11025, 'A throttled viewport must be queued for the next safe fetch window.');
assert.equal(getBuildingFetchDelay(1000, 13000), 1600, 'An elapsed fetch interval should use the normal debounce.');
assert.equal(getBuildingFetchDelay(0, 1000), 1600, 'The initial viewport should not wait for a historical fetch.');

const bounds = { getWest: () => -92.70, getSouth: () => 37.65, getEast: () => -92.62, getNorth: () => 37.71 };
const url = new URL(arcgisFeatureQueryUrl('addresses', 0, bounds, { outFields: ['FID', 'Address'], limit: 100 }));
assert.equal(url.hostname, 'services2.arcgis.com');
assert.equal(url.searchParams.get('outSR'), '4326');
assert.equal(url.searchParams.get('f'), 'geojson');
assert.equal(url.searchParams.get('geometryType'), 'esriGeometryEnvelope');
assert.equal(url.searchParams.get('resultRecordCount'), '100');
assert.ok(url.pathname.endsWith('/EnergovWMP_Map/FeatureServer/0/query'));

const fields = [
  { name: 'OBJECTID', type: 'esriFieldTypeOID' },
  { name: 'FULLADDR' }, { name: 'STREET' }, { name: 'OWNER_NAME' },
  { name: 'OWNADD1' }, { name: 'OWNADDCITY' }, { name: 'SPEED' },
];
assert.deepEqual(safeAddressFields(fields), ['FULLADDR', 'STREET']);
assert.equal(buildAddressWhereClause(fields, "12 O'Neil"), "(FULLADDR LIKE '%12 O''Neil%' OR STREET LIKE '%12 O''Neil%')");
assert.equal(buildAddressWhereClause(fields, 'ab'), null);
assert.deepEqual(safeRoadFields([{ name: 'FENAME' }, { name: 'SPEED' }, { name: 'OWNER_NAME' }]), ['FENAME', 'SPEED']);
assert.deepEqual(safeHydrantFields([{ name: 'AnnoID' }, { name: 'Line_Diam' }, { name: 'Flow_GPM' }]), ['AnnoID', 'Line_Diam']);

// Contract guard: every evidence class emitted by the live GIS and OSM adapters
// must remain admitted by the published feature schema.
const featureSchema = JSON.parse(readFileSync(new URL('../schemas/lebanon-digital-twin-feature-v1.schema.json', import.meta.url), 'utf8'));
const allowedEvidenceClasses = featureSchema.properties.properties.properties._twin.properties.evidenceClass.enum;
const adapterEvidenceClasses = [
  ...new Set([
    ...Object.values(CITY_GIS.layers).map(layer => layer.sourceClass),
    'PUBLIC_VOLUNTEER_MAP_DATA',
  ]),
];
for (const evidenceClass of adapterEvidenceClasses) {
  assert.ok(allowedEvidenceClasses.includes(evidenceClass), 'Schema must allow adapter evidence class: ' + evidenceClass);
}

const source = { id: 'fixture', label: 'Fixture GIS', url: 'https://example.org/layer', evidenceClass: 'PUBLIC_CITY_GIS', sourceLastEditAt: '2026-12-26T00:00:00.000Z' };
const feature = normalizeFeature({ type: 'Feature', id: 7, geometry: { type: 'Point', coordinates: [-92.66, 37.68] }, properties: { Address: '100 Main St' } }, source, '2026-12-27T12:00:00.000Z');
assert.equal(feature.properties._twin.evidenceClass, 'PUBLIC_CITY_GIS');
assert.equal(feature.properties._twin.operationallyVerified, false);
assert.equal(feature.properties._twin.methodVersion, TWIN_METHOD_VERSION);
assert.equal(feature.properties._twin.sourceLastEditAt, source.sourceLastEditAt);
assert.equal(normalizeFeature(null, source), null);
assert.equal(normalizeFeatureCollection({ type: 'FeatureCollection', features: [feature] }, source).features.length, 1);
assert.throws(() => normalizeFeatureCollection({ type: 'Feature', features: [] }, source));

const buildings = normalizeOsmBuildings({ elements: [
  { type: 'way', id: 10, tags: { building: 'yes', name: 'Mapped Hall', height: '12' }, geometry: [{ lat: 37.68, lon: -92.66 }, { lat: 37.68, lon: -92.65 }, { lat: 37.69, lon: -92.65 }, { lat: 37.68, lon: -92.66 }] },
  { type: 'node', id: 11, tags: { building: 'yes' }, lat: 37.68, lon: -92.66 },
] }, '2026-12-27T12:00:00.000Z');
assert.equal(buildings.features.length, 1);
assert.equal(buildings.features[0].properties._twin.geometryCompleteness, 'UNKNOWN');
assert.equal(buildings.features[0].properties._twin.operationallyVerified, false);
assert.equal(buildings.features[0].properties._twin.evidenceClass, 'PUBLIC_VOLUNTEER_MAP_DATA');

const snapshot = buildLebanonWorldModelSnapshot({
  layers: { addresses: { type: 'FeatureCollection', features: [feature] }, buildings },
  capturedAt: '2026-12-27T12:00:00.000Z',
  snapshotId: 'fixture-snapshot',
});
assert.equal(snapshot.twin_region_id, 'lebanon-mo-us');
assert.equal(snapshot.coordinate_system, 'EPSG:4326');
assert.deepEqual(JSON.parse(snapshot.measured_json), []);
assert.deepEqual(JSON.parse(snapshot.historical_json), []);
assert.deepEqual(JSON.parse(snapshot.predicted_json), []);
assert.deepEqual(JSON.parse(snapshot.hazards_json), []);
assert.equal(JSON.parse(snapshot.quality_json).status, 'NOT_ASSESSED');
assert.equal(JSON.parse(snapshot.geographic_reference_json).feature_count, 2);
assert.equal(JSON.parse(snapshot.source_manifest_json)[0].source_id, 'fixture');
console.log('Lebanon digital twin contract: PASS');
