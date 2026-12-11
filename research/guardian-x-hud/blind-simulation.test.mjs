import test from 'node:test';import assert from 'node:assert/strict';import {scenario,estimate,evaluate} from './blind-simulation.mjs';
test('seed reproducibility',()=>assert.deepEqual(scenario(42),scenario(42)));
test('missing evidence abstains',()=>assert.equal(estimate([]),null));
test('single source abstains',()=>assert.equal(estimate([{source:'radar',x:1,y:2,sigma:1,evidenceClass:'simulated'}]),null));
test('synthetic classification preserved',()=>{const o={x:1,y:2,sigma:1,evidenceClass:'simulated'};const p=estimate([{...o,source:'radar'},{...o,source:'thermal'}]);assert.equal(p.evidenceClass,'simulated');assert.equal(p.calibrated,false);assert.equal(p.x,1)});
test('evaluation accounts for all scenarios',()=>{const r=evaluate(123,1000);assert.equal(r.positives+r.negatives,1000);assert.equal(r.matched+r.misses,r.positives);assert.ok(r.falseAlarms<=r.negatives)});
