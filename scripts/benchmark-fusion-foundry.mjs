import { fusePositionObservations } from '../src/lib/fusion/consensus.js';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
// Synthetic fixtures only; MEASURED is an adapter label required by the
// experimental API, never a claim about fixture provenance. No live ingestion.
let state = 417;
const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
const noise = () => (random() + random() + random() + random() - 2);
const nowMs = 10000;
const scenarios = ['independent-noise','shared-bias','outlier','sensor-loss'];
const rows = [];
for (const scenario of scenarios) {
  const stats = { baseline: [], robust: [] };
  let unavailable = 0, elapsedMs = 0;
  for (let i = 0; i < 256; i++) {
    const truth = random() * 20;
    const bias = scenario === 'shared-bias' ? noise() * 2 : 0;
    const observations = Array.from({length: scenario === 'sensor-loss' ? 1 : 5}, (_, j) => ({
      sourceId: 'synthetic-' + j, evidenceClass: 'MEASURED',
      position: {x: truth + bias + noise() * .4 + (scenario === 'outlier' && j === 4 ? 10 : 0), y: 0, z: 0},
      coordinateFrame: 'synthetic-local', clockDomain: 'synthetic-clock',
      units: 'm', timestampMs: nowMs - 10, uncertainty: .4
    }));
    const mean = observations.reduce((s,o) => s + o.position.x, 0) / observations.length;
    const start = performance.now();
    const result = fusePositionObservations(observations, {nowMs});
    elapsedMs += performance.now() - start;
    if (result.status !== 'CANDIDATE') { unavailable++; continue; }
    assert.ok(Number.isFinite(result.position.x));
    stats.baseline.push(Math.abs(mean - truth));
    stats.robust.push(Math.abs(result.position.x - truth));
  }
  const summarize = values => {
    if (!values.length) return null;
    const sorted = [...values].sort((a,b)=>a-b);
    return {mae: values.reduce((a,b)=>a+b,0)/values.length, p95: sorted[Math.ceil(.95*sorted.length)-1]};
  };
  rows.push({scenario, trials:256, pairedTrials:stats.robust.length, unavailable, baseline:summarize(stats.baseline), robust:summarize(stats.robust), elapsedMs});
}
assert.equal(rows.find(r=>r.scenario==='sensor-loss').unavailable,256);
console.log(JSON.stringify({schemaVersion:1,evidenceClass:'SIMULATED',seed:417,independentlyValidated:false,rows},null,2));
