import assert from 'node:assert/strict';
import {
  boundsOfGeometry,
  buildOverpassBuildingQuery,
  centroidOfRing,
  isPolygonGeometry,
  pointInPolygonGeometry,
} from '../src/lib/lebanonTwin/geo.js';

const square = {
  type: 'Polygon',
  coordinates: [[[-92.7, 37.6], [-92.6, 37.6], [-92.6, 37.7], [-92.7, 37.7], [-92.7, 37.6]]],
};

assert.equal(isPolygonGeometry(square), true);
assert.equal(isPolygonGeometry({ type: 'Point', coordinates: [-92.65, 37.65] }), false);
assert.deepEqual(boundsOfGeometry(square), { west: -92.7, south: 37.6, east: -92.6, north: 37.7 });
assert.equal(pointInPolygonGeometry([-92.65, 37.65], square), true);
assert.equal(pointInPolygonGeometry([-92.8, 37.65], square), false);
assert.deepEqual(centroidOfRing(square.coordinates[0]).map((v) => Number(v.toFixed(4))), [-92.65, 37.65]);
assert.match(buildOverpassBuildingQuery(boundsOfGeometry(square)), /way\["building"\]/);
assert.match(buildOverpassBuildingQuery(boundsOfGeometry(square), 3600140312), /area:3600140312/);
assert.throws(() => buildOverpassBuildingQuery(boundsOfGeometry(square), -1), /Overpass area ID/);
assert.throws(() => buildOverpassBuildingQuery({ south: 1, west: 2, north: 0, east: 3 }), /Valid south/);

console.log('Lebanon twin geospatial intake tests passed.');
import { fetchLebanonOsmBuildings } from '../src/lib/lebanonTwin/geo.js';

let overpassCalls = 0;
const mockFetch = async (url, options = {}) => {
  if (String(url).startsWith('https://nominatim.test/')) {
    return {
      ok: true,
      json: async () => [{
        osm_type: 'relation',
        osm_id: 140312,
        category: 'boundary',
        type: 'administrative',
        display_name: 'Lebanon, Laclede County, Missouri, United States',
        geojson: square,
      }],
    };
  }
  overpassCalls += 1;
  assert.equal(options.method, 'POST');
  assert.match(decodeURIComponent(options.body), /area:3600140312/);
  return {
    ok: true,
    json: async () => ({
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
      }],
    }),
  };
};
const imported = await fetchLebanonOsmBuildings({
  fetchImpl: mockFetch,
  now: () => '2026-12-28T00:00:00.000Z',
  nominatimEndpoint: 'https://nominatim.test/search',
  overpassEndpoint: 'https://overpass.test/api/interpreter',
});
assert.equal(overpassCalls, 1);
assert.equal(imported.metadata.boundary_source_id, 'osm:relation/140312');
assert.equal(imported.features.length, 1);
assert.equal(imported.features[0].properties.validation_state, 'UNVERIFIED');
assert.equal(imported.features[0].properties.license, 'ODbL-1.0');

let blockedOverpassCalls = 0;
await assert.rejects(
  fetchLebanonOsmBuildings({
    fetchImpl: async (url) => {
      if (String(url).startsWith('https://nominatim.test/')) {
        return { ok: true, json: async () => [{ display_name: 'Lebanon, Pennsylvania, USA', category: 'boundary', type: 'administrative', geojson: square }] };
      }
      blockedOverpassCalls += 1;
      return { ok: true, json: async () => ({ elements: [] }) };
    },
    nominatimEndpoint: 'https://nominatim.test/search',
    overpassEndpoint: 'https://overpass.test/api/interpreter',
  }),
  /No verified Lebanon, Missouri administrative boundary/
);
assert.equal(blockedOverpassCalls, 0);

console.log('Lebanon OSM intake mock tests passed.');

