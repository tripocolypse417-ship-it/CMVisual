import assert from 'node:assert/strict';
import { finiteSensorNumber, hasPolarMeasurement } from '../src/lib/sensorNumbers.js';
import { distanceErrorMeters, headingErrorDegrees, latencyMetrics, errorMetrics } from '../src/lib/validationMetrics.js';

const numbers = [[null,null],[undefined,null],['',null],['  ',null],[false,null],[true,null],[[],null],[{},null],[NaN,null],[Infinity,null],['0x12',null],['2.5',2.5],[0,0],['-1e-2',-.01],['1e999',null]];
for (const [value,expected] of numbers) assert.equal(finiteSensorNumber(value),expected);
const polar = [[{angle:0,distance:0},true],[{angle:null,distance:0},false],[{angle:0,distance:null},false],[{angle:0,distance:-2},false],[{angle:361,distance:2},false],[{angle:'90',distance:'2'},true]];
for (const [value,expected] of polar) assert.equal(hasPolarMeasurement(value),expected);
assert.equal(errorMetrics([null], [0]).n,0);
assert.equal(errorMetrics([' '], [0]).mae,null);
assert.equal(errorMetrics([false], [0]).n,0);
assert.equal(errorMetrics([0], [0]).mae,0);
assert.equal(distanceErrorMeters([{distance:null}],[{distance:0}]).n,0);
assert.equal(distanceErrorMeters([{distance:0}],[{distance:0}]).n,1);
assert.equal(headingErrorDegrees([{heading:null}],[{heading:0}]).n,0);
assert.equal(headingErrorDegrees([{heading:359}],[{heading:1}]).mae,2);
assert.equal(latencyMetrics([{receivedAt:10,observedAt:null}]).n,0);
assert.equal(latencyMetrics([{receivedAt:10,observedAt:0}]).meanMs,10);
console.log('31 numeric ingress and metric regression checks passed (synthetic).');
