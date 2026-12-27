import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluatePredictionCalibration } from './predictionCalibration.js';

const prediction = {
  trackId: 'track-1', generatedAt: 1000,
  horizons: [{ horizonMs: 1000, position: { x: 2, z: 3 }, uncertaintyM: 0.5 }],
};
const measured = {
  trackId: 'track-1', observedAt: 2000, position: { x: 2.2, z: 3 },
  evidenceClass: 'MEASURED', integrityState: 'VERIFIED',
};

describe('prediction calibration evidence integrity', () => {
  it('compares only integrity-verified measured observations', () => {
    const result = evaluatePredictionCalibration([prediction], [measured], { evaluatedAt: 3000 });
    assert.equal(result.count, 1);
    assert.equal(result.status, 'DESCRIPTIVE_COMPARISON_ONLY');
    assert.equal(result.calibrationClaimAllowed, false);
    assert.ok(result.meanAbsoluteErrorM > 0.19 && result.meanAbsoluteErrorM < 0.21);
  });
  it('does not substitute receipt or current time for a missing measurement timestamp', () => {
    const result = evaluatePredictionCalibration([prediction], [{
      ...measured, observedAt: null, receivedAt: 2000,
    }], { evaluatedAt: 3000 });
    assert.equal(result.count, 0);
    assert.equal(result.excluded.missingTimestamp, 1);
  });
  it('rejects predicted, inferred, derived, and unverified observations as ground truth', () => {
    for (const patch of [
      { evidenceClass: 'PREDICTED', integrityState: 'VERIFIED' },
      { evidenceClass: 'INFERRED', integrityState: 'VERIFIED' },
      { evidenceClass: 'DERIVED', integrityState: 'VERIFIED' },
      { evidenceClass: 'MEASURED', integrityState: 'UNASSESSED' },
    ]) {
      const result = evaluatePredictionCalibration([prediction], [{ ...measured, ...patch }]);
      assert.equal(result.count, 0);
      assert.equal(result.excluded.unverifiedEvidence, 1);
    }
  });
  it('does not silently treat null coordinates as zero', () => {
    const result = evaluatePredictionCalibration([prediction], [{
      ...measured, position: { x: null, z: 3 },
    }]);
    assert.equal(result.count, 0);
    assert.equal(result.excluded.invalidPosition, 1);
  });
  it('reports insufficient samples without manufacturing a score', () => {
    const result = evaluatePredictionCalibration([prediction], []);
    assert.equal(result.status, 'INSUFFICIENT_VERIFIED_SAMPLES');
    assert.equal(result.meanAbsoluteErrorM, null);
    assert.equal(result.within2xReportedUncertaintyPct, null);
    assert.equal('calibrationScore' in result, false);
  });
});
