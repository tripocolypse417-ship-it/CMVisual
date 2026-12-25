import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/components/UnifiedSpatialWorkspace.jsx', import.meta.url), 'utf8');
const helpers = source.slice(source.indexOf('function finiteMeasurement('), source.indexOf('/**\n * CMVisual'));
assert.ok(helpers.includes('function displayEvidenceClass'));
const { finiteMeasurement, displayEvidenceClass } = vm.runInNewContext(helpers + '\n;({ finiteMeasurement, displayEvidenceClass })');
for (const input of [null, undefined, '', '0', false, true, NaN, Infinity, -Infinity, {}]) {
  assert.equal(finiteMeasurement(input), null);
}
for (const input of [0, -1, 1.5]) assert.equal(finiteMeasurement(input), input);
assert.equal(displayEvidenceClass({ source: 'sensor' }), 'UNAVAILABLE');
assert.equal(displayEvidenceClass({ corroborated: true }), 'UNAVAILABLE');
assert.equal(displayEvidenceClass({ evidenceClass: 'simulated' }), 'SIMULATED');
assert.equal(displayEvidenceClass({ evidenceClass: 'invalid' }), 'UNKNOWN');
assert.equal(displayEvidenceClass(null), 'UNAVAILABLE');
assert.ok(source.includes('const x = finiteMeasurement(d?.position?.x)'));
assert.ok(source.includes('const z = finiteMeasurement(d?.position?.z)'));
assert.ok(source.includes('if (x === null || z === null) return null'));
assert.ok(source.includes('receivedAt <= clockMs'));
assert.ok(source.includes('clearInterval(timer)'));
assert.ok(source.includes('d.confidence >= 0 && d.confidence <= 1'));
assert.ok(!source.includes("d.source ? 'MEASURED'"));
console.log('Spatial helper regression and source guards passed; not a browser or physical validation test.');
