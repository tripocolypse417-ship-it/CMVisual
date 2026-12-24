import assert from 'node:assert/strict';
import {evaluateFusion} from '../src/lib/fusion/fusionEvaluation.mjs';
const row=x=>[{id:'a',reference:[0,0,0],estimate:[x,0,0]}];
const limits={maxRmse:2,maxP95:2,minSamples:1};
assert.equal(evaluateFusion(row(3),row(1),limits).status,'RESEARCH_THRESHOLD_MET');
assert.equal(evaluateFusion(row(1),row(3),limits).status,'HOLD');
assert.ok(evaluateFusion(row(3),row(1),{...limits,minSamples:2}).reasons.includes('INSUFFICIENT_SAMPLES'));
assert.equal(evaluateFusion(row(3),row(3),limits).status,'HOLD');
assert.throws(()=>evaluateFusion(row(3),row(1),{...limits,maxRmse:NaN}));
console.log('Synthetic research evaluation passed; operational acceptance not established.');

// Repeated reference IDs must never inflate qualification sample counts.
assert.throws(()=>evaluateFusion(Array(100).fill(row(3)[0]),Array(100).fill(row(1)[0]),{...limits,minSamples:100}),/duplicate sample ID/);
assert.throws(()=>evaluateFusion([{...row(3)[0],id:' '}],[{...row(1)[0],id:' '}],limits),/sample ID/);
assert.equal(evaluateFusion([...row(3),{...row(3)[0],id:'b'}],[...row(1),{...row(1)[0],id:'b'}],{...limits,minSamples:2}).status,'RESEARCH_THRESHOLD_MET');
