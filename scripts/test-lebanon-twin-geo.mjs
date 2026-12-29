import assert from 'node:assert/strict';
import {
  boundsOfGeometry,
  buildOverpassBuildingQuery,
  centroidOfRing,
  fetchLebanonCityLayer,
  fetchLebanonMicrosoftBuildingFootprints,
  fetchLebanonOfficialBoundary,
  fetchLebanonOsmBuildings,
  fetchLebanonUsgsLidarCoverage,
  fetchLebanonUsgsOneMeterDemCoverage,
  isPolygonGeometry,
  pointInPolygonGeometry,
  polygonIntersectsPolygonGeometry,
} from '../src/lib/lebanonTwin/geo.js';

const square = {
  type: 'Polygon',
  coordinates: [[[-92.7, 37.6], [-92.6, 37.6], [-92.6, 37.7], [-92.7, 37.7], [-92.7, 37.6]]],
};
const response = (payload) => ({ ok: true, status: 200, json: async () => payload });

assert.equal(isPolygonGeometry(square), true);
assert.equal(isPolygonGeometry({ type: 'Point', coordinates: [-92.65, 37.65] }), false);
assert.deepEqual(boundsOfGeometry(square), { west: -92.7, south: 37.6, east: -92.6, north: 37.7 });
assert.equal(pointInPolygonGeometry([-92.65, 37.65], square), true);
assert.equal(pointInPolygonGeometry([-92.8, 37.65], square), false);
const partiallyInsideFootprint = {
  type: 'Polygon',
  coordinates: [[[-92.64, 37.64], [-92.50, 37.64], [-92.50, 37.65], [-92.64, 37.65], [-92.64, 37.64]]],
};
assert.equal(pointInPolygonGeometry([-92.57, 37.645], square), false, 'footprint centroid is outside the city');
assert.equal(polygonIntersectsPolygonGeometry(partiallyInsideFootprint, square), true,
  'partially intersecting footprints must not be dropped because their centroid is outside');
assert.equal(polygonIntersectsPolygonGeometry(
  { type: 'Polygon', coordinates: [[[-92.85,37.64],[-92.84,37.64],[-92.84,37.65],[-92.85,37.65],[-92.85,37.64]]] },
  square
), false, 'disjoint footprints must remain excluded');

const cityWithHole = {
  type: 'Polygon',
  coordinates: [
    square.coordinates[0],
    [[-92.68,37.62],[-92.62,37.62],[-92.62,37.68],[-92.68,37.68],[-92.68,37.62]],
  ],
};
const footprintInsideHole = {
  type: 'Polygon',
  coordinates: [[[-92.67,37.63],[-92.63,37.63],[-92.63,37.67],[-92.67,37.67],[-92.67,37.63]]],
};
assert.equal(polygonIntersectsPolygonGeometry(footprintInsideHole, cityWithHole), false,
  'a footprint entirely inside a municipal polygon hole must not be included');

const cityWithConcaveHole = {
  type: 'Polygon',
  coordinates: [
    [[0,0],[10,0],[10,10],[0,10],[0,0]],
    [[2,2],[8,2],[8,8],[6,8],[6,4],[4,4],[4,8],[2,8],[2,2]],
  ],
};
const footprintCrossingConcaveHole = {
  type: 'Polygon',
  coordinates: [[[3,6],[7,6],[5,3],[3,6]]],
};
assert.equal(pointInPolygonGeometry([3,6], cityWithConcaveHole), false);
assert.equal(pointInPolygonGeometry([7,6], cityWithConcaveHole), false);
assert.equal(pointInPolygonGeometry([5,3], cityWithConcaveHole), false);
assert.equal(polygonIntersectsPolygonGeometry(footprintCrossingConcaveHole, cityWithConcaveHole), true,
  'a footprint whose edges cross a concave hole boundary must be retained');


const cityMultiPolygon = {
  type: 'MultiPolygon',
  coordinates: [
    [[[-92.7,37.6],[-92.68,37.6],[-92.68,37.62],[-92.7,37.62],[-92.7,37.6]]],
    [[[-92.6,37.6],[-92.58,37.6],[-92.58,37.62],[-92.6,37.62],[-92.6,37.6]]],
  ],
};
const footprintAtSecondPart = {
  type: 'Polygon',
  coordinates: [[[-92.595,37.605],[-92.585,37.605],[-92.585,37.615],[-92.595,37.615],[-92.595,37.605]]],
};
assert.equal(polygonIntersectsPolygonGeometry(footprintAtSecondPart, cityMultiPolygon), true,
  'MultiPolygon components must all participate in intersection checks');


assert.deepEqual(centroidOfRing(square.coordinates[0]).map((v) => Number(v.toFixed(4))), [-92.65, 37.65]);
assert.match(buildOverpassBuildingQuery(boundsOfGeometry(square)), /way\["building"\]/);
assert.throws(() => buildOverpassBuildingQuery({ south: 1, west: 2, north: 0, east: 3 }), /Valid south/);

const cityBoundaryMock = async (url) => {
  const parsed = new URL(url);
  if (parsed.searchParams.get('returnIdsOnly') === 'true') return response({ objectIdFieldName: 'FID', objectIds: [1] });
  assert.equal(parsed.searchParams.get('f'), 'geojson');
  assert.equal(parsed.searchParams.get('outSR'), '4326');
  return response({ type: 'FeatureCollection', features: [{ type: 'Feature', id: 1, properties: { FID: 1, NAME: 'Lebanon' }, geometry: square }] });
};
const officialBoundary = await fetchLebanonOfficialBoundary({ fetchImpl: cityBoundaryMock, now: () => '2026-12-28T00:00:00.000Z' });
assert.equal(officialBoundary.features.length, 1);
assert.equal(officialBoundary.features[0].properties.source_id, 'city:COL_RoadsWardsBoundry/1:1');
assert.equal(officialBoundary.metadata.rights_state, 'UNRESOLVED');
assert.equal(officialBoundary.metadata.persistence_allowed, false);

let overpassCalls = 0;
const mockFetch = async (url, options = {}) => {
  if (String(url).includes('/FeatureServer/1/query')) return cityBoundaryMock(url);
  overpassCalls += 1;
  assert.equal(options.method, 'POST');
  assert.match(decodeURIComponent(options.body), /way\["building"\]/);
  return response({
    elements: [{
      type: 'way',
      id: 987654,
      version: 3,
      timestamp: '2026-12-01T00:00:00Z',
      tags: { building: 'yes', name: 'Test Building' },
      geometry: [
        { lon: -92.66, lat: 37.64 },
        { lon: -92.65, lat: 37.64 },
        { lon: -92.65, lat: 37.65 },
        { lon: -92.66, lat: 37.65 },
        { lon: -92.66, lat: 37.64 },
      ],
    }, {
      type: 'way',
      id: 987655,
      version: 1,
      timestamp: '2026-12-01T00:00:00Z',
      tags: { building: 'yes', name: 'Partially inside city' },
      geometry: [
        { lon: -92.64, lat: 37.64 },
        { lon: -92.50, lat: 37.64 },
        { lon: -92.50, lat: 37.65 },
        { lon: -92.64, lat: 37.65 },
        { lon: -92.64, lat: 37.64 },
      ],
    }],
  });
};
const imported = await fetchLebanonOsmBuildings({
  fetchImpl: mockFetch,
  now: () => '2026-12-28T00:00:00.000Z',
  overpassEndpoint: 'https://overpass.test/api/interpreter',
});
assert.equal(overpassCalls, 1);
assert.equal(imported.metadata.boundary_source_id, 'city:COL_RoadsWardsBoundry/1:1');
assert.equal(imported.features.length, 2, 'partially intersecting OSM building footprints are retained');
assert.equal(imported.features[1].id, 'osm:way/987655');
assert.equal(imported.features[0].properties.validation_state, 'UNVERIFIED');
assert.equal(imported.features[0].properties.license, 'ODbL-1.0');
assert.equal(imported.metadata.persistence_allowed, false);
assert.equal(imported.metadata.rights_state, 'MIXED_SOURCE_RIGHTS_UNRESOLVED');

let blockedOverpassCalls = 0;
await assert.rejects(
  fetchLebanonOsmBuildings({
    fetchImpl: async (url) => {
      if (String(url).includes('/FeatureServer/1/query')) {
        const parsed = new URL(url);
        if (parsed.searchParams.get('returnIdsOnly') === 'true') return response({ objectIdFieldName: 'FID', objectIds: [1] });
        return response({
          type: 'FeatureCollection',
          features: [{ type: 'Feature', id: 1, properties: { FID: 1 }, geometry: { type: 'Point', coordinates: [-92.65, 37.65] } }],
        });
      }
      blockedOverpassCalls += 1;
      return response({ elements: [] });
    },
    overpassEndpoint: 'https://overpass.test/api/interpreter',
  }),
  /exactly one valid municipal polygon/
);
assert.equal(blockedOverpassCalls, 0);


let addressQueryFields = '';
await fetchLebanonCityLayer('addresses', {
  fetchImpl: async (url) => {
    const parsed = new URL(url);
    addressQueryFields = parsed.searchParams.get('outFields') || '';
    if (parsed.searchParams.get('returnIdsOnly') === 'true') return response({ objectIdFieldName: 'OBJECTID', objectIds: [] });
    return response({ type: 'FeatureCollection', features: [] });
  },
});
assert.equal(addressQueryFields.includes('OWNADD'), false);
await assert.rejects(
  fetchLebanonCityLayer('addresses', { outFields: 'OBJECTID,OWNADD1', fetchImpl: async () => response({ type: 'FeatureCollection', features: [] }) }),
  /Owner mailing-address fields are excluded/
);
await assert.rejects(
  fetchLebanonCityLayer('addresses', { outFields: '*', fetchImpl: async () => response({ type: 'FeatureCollection', features: [] }) }),
  /Owner mailing-address fields are excluded/
);

let pageCalls = 0;
const pagedFetch = async (url) => {
  const parsed = new URL(url);
  assert.equal(parsed.pathname.endsWith('/FeatureServer/0/query'), true);
  pageCalls += 1;
  if (parsed.searchParams.get('returnIdsOnly') === 'true') return response({ objectIdFieldName: 'FID', objectIds: [3, 1, 2] });
  const ids = parsed.searchParams.get('objectIds').split(',');
  return response({ type: 'FeatureCollection', features: ids.map((id) => ({ id: Number(id), properties: { FID: Number(id) } })) });
};
const roads = await fetchLebanonCityLayer('roads', { fetchImpl: pagedFetch, pageSize: 2 });
assert.equal(pageCalls, 3);
assert.deepEqual(roads.features.map((feature) => feature.id), [1, 2, 3]);
assert.equal(roads.metadata.selected_object_id_count, 3);
assert.equal(roads.metadata.object_id_field, 'FID');
assert.equal(roads.metadata.retrieval_method, 'OBJECT_ID_MANIFEST_BATCHES');
assert.equal(roads.metadata.rights_state, 'UNRESOLVED');
await assert.rejects(fetchLebanonCityLayer('roads', { fetchImpl: async (url) => response(new URL(url).searchParams.get('returnIdsOnly') === 'true' ? { objectIdFieldName: 'FID', objectIds: [7, 7] } : { type: 'FeatureCollection', features: [] }) }), /duplicate object IDs/);
await assert.rejects(fetchLebanonCityLayer('roads', { fetchImpl: async (url) => response(new URL(url).searchParams.get('returnIdsOnly') === 'true' ? { objectIdFieldName: 'FID', objectIds: [7, 8] } : { type: 'FeatureCollection', features: [{ id: 7, properties: { FID: 7 } }] }) }), /object-ID reconciliation failed/);



const footprint = (x1, y1, x2, y2, objectId) => ({
  type: 'Feature',
  id: objectId,
  properties: { OBJECTID: objectId, BlockgroupID: '290899999991', StateAbbrev: 'MO' },
  geometry: { type: 'Polygon', coordinates: [[[x1,y1],[x2,y1],[x2,y2],[x1,y2],[x1,y1]]] },
});
let microsoftPages = 0;
const microsoft = await fetchLebanonMicrosoftBuildingFootprints({
  boundaryFeatureCollection: { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: square, properties: {} }] },
  batchSize: 2,
  fetchImpl: async (url, options = {}) => {
    if (options.method === 'POST') {
      microsoftPages += 1;
      const ids = new URLSearchParams(options.body).get('objectIds').split(',').map(Number);
      return response({
        type: 'FeatureCollection',
        features: ids.map((id) => id === 102
          ? footprint(-92.85,37.64,-92.84,37.65,id)
          : id === 104
            ? footprint(-92.64,37.64,-92.50,37.65,id)
            : footprint(-92.66,37.64,-92.65,37.65,id)),
      });
    }
    const parsed = new URL(url);
    assert.equal(parsed.pathname.endsWith('/MSBFP2/FeatureServer/0/query'), true);
    assert.equal(parsed.searchParams.get('returnIdsOnly'), 'true');
    return response({ objectIds: [101, 102, 103, 104] });
  },
});
assert.equal(microsoftPages, 2);
assert.equal(microsoft.metadata.selected_object_id_count, 4);
assert.equal(microsoft.features.length, 3, 'partially intersecting Microsoft footprints are retained');
assert.equal(microsoft.features[2].id, 'microsoft:USBuildingFootprints:104');
assert.equal(microsoft.features[2].properties.spatial_filter, 'POLYGON_INTERSECTION_WITH_OFFICIAL_CITY_BOUNDARY');
assert.equal(microsoft.features[0].id, 'microsoft:USBuildingFootprints:101');
assert.equal(microsoft.features[0].properties.license, 'ODbL-1.0');
assert.equal(microsoft.features[0].properties.height, null);
assert.equal(microsoft.metadata.rights_state, 'ODBL_REVIEW_REQUIRED');
assert.equal(microsoft.metadata.persistence_allowed, false);

const lidarIndex = await fetchLebanonUsgsLidarCoverage(square, {
  fetchImpl: async (url) => {
    const parsed = new URL(url);
    assert.equal(parsed.pathname.endsWith('/MapServer/8/query'), true);
    assert.equal(parsed.searchParams.get('inSR'), '4326');
    return response({
      type: 'FeatureCollection',
      features: [{
        type: 'Feature',
        geometry: square,
        properties: { project: 'MO_FEMA_R7_North_2017_D18', workunit: 'MO_FEMAR7_North_A4_2017', ql: 'QL 2', dem_gsd_meters: 1 },
      }],
    });
  },
});
assert.equal(lidarIndex.features[0].properties.ql, 'QL 2');
assert.equal(lidarIndex.metadata.rights_state, 'APPROVED');
assert.equal(lidarIndex.metadata.persistence_allowed, true);
assert.equal(lidarIndex.metadata.offline_cache_allowed, true);
assert.equal(lidarIndex.metadata.license, 'Public domain (USGS 3DEP)');
assert.equal(lidarIndex.metadata.source_id, 'usgs:3dep:8');
assert.match(lidarIndex.metadata.terms_url, /^https:\/\//);

const demIndex = await fetchLebanonUsgsOneMeterDemCoverage(square, {
  fetchImpl: async (url) => {
    assert.equal(new URL(url).pathname.endsWith('/MapServer/18/query'), true);
    return response({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: square, properties: { project: 'MO_FEMA_R7_North_2017_D18' } }] });
  },
});
assert.equal(demIndex.metadata.layer, '1 Meter DEM');
assert.equal(demIndex.metadata.rights_state, 'APPROVED');
assert.equal(demIndex.metadata.persistence_allowed, true);
await assert.rejects(fetchLebanonUsgsLidarCoverage({ type: 'Point', coordinates: [0, 0] }), /valid Lebanon municipal polygon/);

console.log('Lebanon twin geospatial intake tests passed.');


let oversizedGeometryRequests = 0;
await assert.rejects(
  fetchLebanonCityLayer('roads', {
    maxFeatures: 2,
    fetchImpl: async (url) => {
      const parsed = new URL(url);
      if (parsed.searchParams.get('returnIdsOnly') === 'true') {
        return response({ objectIdFieldName: 'FID', objectIds: [1, 2, 3] });
      }
      oversizedGeometryRequests += 1;
      return response({ type: 'FeatureCollection', features: [] });
    },
  }),
  /object-ID manifest exceeds maxFeatures/
);
assert.equal(oversizedGeometryRequests, 0, 'oversized GIS manifests must be rejected before geometry retrieval');

await assert.rejects(
  fetchLebanonCityLayer('roads', { maxFeatures: 100001, fetchImpl: async () => response({}) }),
  /maxFeatures must be an integer from 1 to 100000/
);
