import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { assessForecastReadiness } from './predictionSafetyGate.js';
import { scorePositionForecasts } from './forecastBacktest.js';
import { evaluateForecastPromotion } from './forecastChampionGate.js';
import { prioritizeEvidenceRequests } from './forecastActiveSensing.js';

const nowMs = 10000;
const sample = (timestampMs) => ({ timestampMs, receivedAtMs: timestampMs + 10, x: 1, y: 2, uncertainty: 0.2, sourceId: 'device-a', coordinateFrame: 'local-survey', clockDomain: 'normalized', evidenceClass: 'MEASURED' });
describe('prediction research safeguards', () => {
  it('admits only experimental forecasts with compatible evidence', () => {
    const result = assessForecastReadiness({ observations: [sample(9000),sample(9200),sample(9400)], horizonSec: 2, nowMs });
    assert.equal(result.status, 'EXPERIMENTAL_READY');
    assert.equal(result.operationalUseAllowed, false);
  });
  it('refuses hindsight data captured before but received after the forecast cutoff', () => {
    const result = assessForecastReadiness({ observations: [sample(9000), sample(9200), { ...sample(9400), receivedAtMs: nowMs + 1 }], horizonSec: 2, nowMs });
    assert.equal(result.status, 'INSUFFICIENT_DATA');
    assert.equal(result.reason, 'NOT_KNOWN_AT_CUTOFF');
    assert.equal(result.operationalUseAllowed, false);
  });
  it('requires explicit normalized receipt provenance', () => {
    for (const receivedAtMs of [undefined, null, '9500', 9399]) {
      const result = assessForecastReadiness({ observations: [sample(9000), sample(9200), { ...sample(9400), receivedAtMs }], horizonSec: 2, nowMs });
      assert.equal(result.reason, 'INVALID_RECEIPT_TIMESTAMP');
    }
  });
  it('admits a receipt exactly at the cutoff and records the cutoff', () => {
    const result = assessForecastReadiness({ observations: [sample(9000), { ...sample(9400), receivedAtMs: nowMs }, sample(9200)], horizonSec: 2, nowMs });
    assert.equal(result.status, 'EXPERIMENTAL_READY');
    assert.equal(result.evidenceCutoffMs, nowMs);
  });
  it('abstains rather than throwing on a null observation', () => {
    const result = assessForecastReadiness({ observations: [sample(9000), null, sample(9400)], horizonSec: 2, nowMs });
    assert.equal(result.reason, 'INVALID_OBSERVATION');
  });
  it('rejects incompatible timing', () => {
    const result = assessForecastReadiness({ observations: [sample(9000),sample(9200),{...sample(9400),clockDomain:'other'}], horizonSec:2, nowMs });
    assert.equal(result.status, 'INSUFFICIENT_DATA');
  });
  it('refuses to score unverified truth', () => {
    assert.equal(scorePositionForecasts([{id:'case1', predicted:{x:1,y:1},groundTruth:{x:1,y:1},baseline:{x:0,y:0},horizonSec:1}]).evaluated, 0);
  });
  it('does not promote models without independent testing', () => {
    assert.equal(evaluateForecastPromotion({candidate:{},baseline:{},evaluation:{}}).promote, false);
  });
  it('requests only authorized measurements without activation', () => {
    const result = prioritizeEvidenceRequests({ gaps:[{kind:'temperature',importance:2}], sensors:[{id:'a',measures:['temperature'],available:true,authorized:false,expectedReduction:0.9,cost:0},{id:'b',measures:['temperature'],available:true,authorized:true,expectedReduction:0.5,cost:1}] });
    assert.deepEqual(result.requests.map(r=>r.sensorId), ['b']);
    assert.equal(result.autonomousSensorActivationAllowed, false);
  });
});
