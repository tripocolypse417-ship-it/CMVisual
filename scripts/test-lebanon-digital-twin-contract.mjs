import assert from 'node:assert/strict';
import {
  arcgisFeatureQueryUrl, buildAddressWhereClause, normalizeFeature,
  normalizeFeatureCollection, normalizeOsmBuildings, safeAddressFields,
  safeRoadFields, safeHydrantFields, TWIN_METHOD_VERSION,
} from '../src/lib/lebanonDigitalTwin.js';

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

const source = { id: 'fixture', label: 'Fixture GIS', url: 'https://example.org/layer', evidenceClass: 'PUBLIC_CITY_GIS' };
const feature = normalizeFeature({ type: 'Feature', id: 7, geometry: { type: 'Point', coordinates: [-92.66, 37.68] }, properties: { Address: '100 Main St' } }, source, '2026-12-27T12:00:00.000Z');
assert.equal(feature.properties._twin.evidenceClass, 'PUBLIC_CITY_GIS');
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
