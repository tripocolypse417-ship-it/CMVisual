import assert from 'node:assert/strict';
import { isPointWithinGeoJson } from '../src/lib/lebanonTwin/spatialEvidence.js';

const polygon = {
  type: 'Feature',
  properties: {},
  geometry: {
    type: 'Polygon',
    coordinates: [
      [[-93, 37], [-92, 37], [-92, 38], [-93, 38], [-93, 37]],
      [[-92.8, 37.2], [-92.2, 37.2], [-92.2, 37.8], [-92.8, 37.8], [-92.8, 37.2]],
    ],
  },
};
assert.equal(isPointWithinGeoJson(-92.95, 37.05, polygon), true);
assert.equal(isPointWithinGeoJson(-92.5, 37.5, polygon), false);
assert.equal(isPointWithinGeoJson(-91.9, 37.5, polygon), false);
assert.equal(isPointWithinGeoJson(-181, 37.5, polygon), false);
assert.equal(isPointWithinGeoJson(-92.5, 91, polygon), false);

const multi = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: [
      [[[-94, 36], [-93.5, 36], [-93.5, 36.5], [-94, 36.5], [-94, 36]]],
      [[[-92, 37], [-91.5, 37], [-91.5, 37.5], [-92, 37.5], [-92, 37]]],
    ] } },
  ],
};
assert.equal(isPointWithinGeoJson(-93.8, 36.2, multi), true);
assert.equal(isPointWithinGeoJson(-91.8, 37.2, multi), true);
assert.equal(isPointWithinGeoJson(-90, 37.2, multi), false);
console.log('Lebanon WGS84 spatial evidence boundary checks: PASS');
