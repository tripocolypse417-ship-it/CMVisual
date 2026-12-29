import assert from 'node:assert/strict';
import { assessFusionEvidence, fuseHypothesisEvidence, fuseHypotheses } from '../src/lib/lifegridFusion.js';

const now = Date.parse('2026-12-28T20:00:00.000Z');
const base = {
  evidenceId: 'e1', hypothesisId: 'occupant-presence-zone-a', sourceId: 'thermal-1',
  correlationGroup: 'device-1-camera-stack', observedAt: now - 1000,
  evidenceClass: 'MEASURED', integrityState: 'VERIFIED', qualityStatus: 'ACCEPTED',
  calibrationReference: 'cal-thermal-2026-01', likelihoodRatio: 4, reliability: 0.8,
  direction: 'SUPPORT'
};

assert.equal(assessFusionEvidence(base, { now }).accepted, true);
assert.equal(assessFusionEvidence({ ...base, observedAt: now - 60000 }, { now }).reasons.includes('STALE_EVIDENCE'), true);
assert.equal(assessFusionEvidence({ ...base, likelihoodRatio: null }, { now }).accepted, false);
assert.equal(assessFusionEvidence({ ...base, integrityState: 'UNASSESSED' }, { now }).accepted, false);
const { qualityStatus, ...withoutQuality } = base;
assert.equal(assessFusionEvidence(withoutQuality, { now }).accepted, false);
assert.equal(assessFusionEvidence({ ...base, direction: 'REFUTE', likelihoodRatio: 4 }, { now }).reasons.includes('DIRECTION_LIKELIHOOD_RATIO_MISMATCH'), true);
assert.equal(assessFusionEvidence({ ...base, evidenceClass: 'SIMULATED' }, { now }).accepted, false);

const single = fuseHypothesisEvidence([base], { hypothesisId: base.hypothesisId, priorProbability: 0.1, now });
assert.equal(single.status, 'SUPPORTS_HYPOTHESIS');
assert.ok(single.probability > 0.1 && single.probability < 1);

// Two observations from one correlated sensor stack cannot double-count.
const duplicate = { ...base, evidenceId: 'e2', sourceId: 'camera-derived-track', likelihoodRatio: 4 };
const one = fuseHypothesisEvidence([base], { hypothesisId: base.hypothesisId, priorProbability: 0.1, now });
const twoCorrelated = fuseHypothesisEvidence([base, duplicate], { hypothesisId: base.hypothesisId, priorProbability: 0.1, now });
assert.equal(twoCorrelated.probability, one.probability);
assert.equal(twoCorrelated.independentCorrelationGroups, 1);

// Independent evidence can add information; refuting evidence remains visible as conflict.
const independent = { ...base, evidenceId: 'e3', sourceId: 'uwb-2', correlationGroup: 'uwb-anchor-network', likelihoodRatio: 3 };
const corroborated = fuseHypothesisEvidence([base, independent], { hypothesisId: base.hypothesisId, priorProbability: 0.1, now });
assert.ok(corroborated.probability > one.probability);
const refuting = { ...base, evidenceId: 'e4', sourceId: 'gas-1', correlationGroup: 'gas-network', direction: 'REFUTE', likelihoodRatio: 0.2 };
const conflicted = fuseHypothesisEvidence([base, refuting], { hypothesisId: base.hypothesisId, priorProbability: 0.1, now });
assert.equal(conflicted.status, 'CONFLICTING_EVIDENCE');

// No calibrated likelihood ratio or no eligible evidence means no posterior.
const uncalibrated = fuseHypothesisEvidence([{ ...base, likelihoodRatio: null }], { hypothesisId: base.hypothesisId, priorProbability: 0.1, now });
assert.equal(uncalibrated.probability, null);
assert.equal(uncalibrated.status, 'INSUFFICIENT_EVIDENCE');
const invalidPrior = fuseHypothesisEvidence([base], { hypothesisId: base.hypothesisId, priorProbability: 1, now });
assert.equal(invalidPrior.status, 'BLOCKED');

const multi = fuseHypotheses([base, independent], { [base.hypothesisId]: 0.1 }, { now });
assert.equal(multi.length, 1);
assert.equal(multi[0].hypothesisId, base.hypothesisId);

console.log('LIFEGRID fusion kernel regression tests: PASS');
