import assert from 'node:assert/strict';
export function challengeMetric(m) {
  if(!m || !['lower','higher'].includes(m.direction) || !Number.isFinite(m.minimumGain) || m.minimumGain<=0 || !Number.isFinite(m.regressionTolerance) || m.regressionTolerance<0 || !Number.isInteger(m.pairedTrials) || m.pairedTrials<30 || !m.protocolId || !m.datasetDigest || !m.baselineId || !Array.isArray(m.gainInterval) || m.gainInterval.length!==2 || !m.gainInterval.every(Number.isFinite) || m.gainInterval[0]>m.gainInterval[1]) return 'HOLD_INCOMPLETE';
  const [lo,hi]=m.gainInterval;
  if(hi < -m.regressionTolerance) return 'REGRESSION';
  if(lo < -m.regressionTolerance) return 'HOLD_UNCERTAIN_REGRESSION';
  if(lo >= m.minimumGain) return 'IMPROVEMENT_CANDIDATE';
  return 'NO_DEMONSTRATED_IMPROVEMENT';
}
// Gain intervals must be externally computed from paired outcomes, positive means better.
// This prototype checks supplied summaries, not their authenticity or statistical validity.
const base={direction:'lower',minimumGain:0.05,regressionTolerance:0.01,pairedTrials:100,protocolId:'synthetic',datasetDigest:'fixture',baselineId:'fixture',gainInterval:[0.06,0.1]};
for(const [patch,expected] of [[{},'IMPROVEMENT_CANDIDATE'],[{gainInterval:[-0.1,-0.02]},'REGRESSION'],[{gainInterval:[-0.02,0.1]},'HOLD_UNCERTAIN_REGRESSION'],[{gainInterval:[0,0.04]},'NO_DEMONSTRATED_IMPROVEMENT'],[{pairedTrials:2},'HOLD_INCOMPLETE'],[{gainInterval:[1,0]},'HOLD_INCOMPLETE'],[{datasetDigest:''},'HOLD_INCOMPLETE']]) assert.equal(challengeMetric({...base,...patch}),expected);
console.log(JSON.stringify({evidenceClass:'SIMULATED',testsPassed:7,independentlyValidated:false,operationalPromotion:false}));
