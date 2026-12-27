import assert from 'node:assert/strict';
import {
  arcgisFeatureQueryUrl, buildAddressWhereClause, normalizeFeature,
  normalizeFeatureCollection, normalizeOsmBuildings, safeAddressFields,
  TWIN_METHOD_VERSION,
} from '../src/lib/lebanonDigitalTwin.js';

const bounds = { getWest: () => -92.70, getSouth: () => 37.65, getEast: () => -92.62, getNorth: () => 37.71 };
const url = new URL(arcgisFeatureQueryUrl(1, bounds, { outFields: ['OBJECTID', 'FULLADDR'], limit: 100 }));
assert.equal(url.searchParams.get('outSR'), '4326');
assert.equal(url.searchParams.get('f'), 'geojson');
assert.equal(url.searchParams.get('geometryType'), 'esriGeometryEnvelope');
assert.equal(url.searchParams.get('resultRecordCount'), '100');

const fields = [{ name: 'OBJECTID' }, { name: 'FULLADDR' }, { name: 'OWNER_NAME' }, { name: 'STREET' }, { name: 'bad field' }];
assert.deepEqual(safeAddressFields(fields), ['FULLADDR', 'STREET']);
assert.equal(buildAddressWhereClause(fields, "12 O'Neil"), "(FULLADDR LIKE '%12 O''Neil%' OR STREET LIKE '%12 O''Neil%')");
assert.equal(buildAddressWhereClause(fields, 'ab'), null);

const source = { id: 'fixture', label: 'Fixture GIS', url: 'https://example.org/layer' };
const feature = normalizeFeature({ type: 'Feature', id: 7, geometry: { type: 'Point', coordinates: [-92.66, 37.68] }, properties: { FULLADDR: '100 Main St' } }, source, '2026-12-27T12:00:00.000Z');
assert.equal(feature.properties._twin.evidenceClass, 'PUBLIC_GIS_REFERENCE');
assert.equal(feature.properties._twin.operationallyVerified, false);
assert.equal(feature.properties._twin.methodVersion, TWIN_METHOD_VERSION);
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
console.log('Lebanon digital twin contract: PASS');
