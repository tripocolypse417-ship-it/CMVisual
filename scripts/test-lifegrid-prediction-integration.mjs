import assert from 'node:assert/strict';
import { buildEvidenceFusedPrediction } from '../src/lib/predictionEngine.js';

const now = Date.parse('2026-12-28T20:00:00.000Z');
const evidence = [{
  evidenceId: 'thermal-01', hypothesisId: 'presence-zone-01', sourceId: 'thermal-camera-01',
  correlationGroup: 'payload-01', observedAt: now - 500,
  evidenceClass: 'MEASURED', integrityState: 'VERIFIED', qualityStatus: 'ACCEPTED',
  calibrationReference: 'calibration-record-01', likelihoodRatio: 3, reliability: 0.75,
  direction: 'SUPPORT'
}];
const result = buildEvidenceFusedPrediction({
  hypothesisId: 'presence-zone-01', evidence, priorProbability: 0.1, now
});
assert.equal(result.evidenceClass, 'PREDICTED');
assert.equal(result.operationalAuthorization, 'NONE');
assert.ok(result.probability > 0.1);
assert.equal(result.status, 'SUPPORTS_HYPOTHESIS');

const blocked = buildEvidenceFusedPrediction({
  hypothesisId: 'presence-zone-01', evidence, priorProbability: null, now
});
assert.equal(blocked.probability, null);
assert.equal(blocked.status, 'BLOCKED');

console.log('LIFEGRID prediction-engine integration checks: PASS');
