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
assert.throws(() => buildOverpassBuildingQuery({ south: 1, west: 2, north: 0, east: 3 }), /Valid south/);

console.log('Lebanon twin geospatial intake tests passed.');
