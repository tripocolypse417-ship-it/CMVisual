import assert from 'node:assert/strict';
export function qualifyResearch(report) {
  const reasons=[];
  if(report?.evidenceClass !== 'SIMULATED') reasons.push('RESEARCH_EVIDENCE_REQUIRED');
  if(report?.operationalPromotion !== false) reasons.push('OPERATIONAL_PROMOTION_PROHIBITED');
  for(const key of ['accuracy','latency','reliability','security','energy','cost','interoperability']){
    const m=report?.metrics?.[key];
    if(!m || !Number.isFinite(m.baseline) || !Number.isFinite(m.candidate) || !['lower','higher'].includes(m.direction) || typeof m.unit!=='string' || !m.unit.trim()) { reasons.push('MISSING_METRIC:'+key); continue; }
    if(m.direction==='lower'?m.candidate>m.baseline:m.candidate<m.baseline) reasons.push('REGRESSION:'+key);
  }
  return {status:reasons.length?'HOLD':'ELIGIBLE_FOR_FURTHER_RESEARCH',reasons,operationalPromotion:false};
}
const metrics=Object.fromEntries(['accuracy','latency','reliability','security','energy','cost','interoperability'].map(k=>[k,{baseline:1,candidate:1,direction:'lower',unit:'synthetic fixture'}]));
const fixture={evidenceClass:'SIMULATED',operationalPromotion:false,metrics};
assert.equal(qualifyResearch(fixture).status,'ELIGIBLE_FOR_FURTHER_RESEARCH');
assert.equal(qualifyResearch({}).status,'HOLD');
assert.ok(qualifyResearch({...fixture,operationalPromotion:true}).reasons.includes('OPERATIONAL_PROMOTION_PROHIBITED'));
assert.ok(qualifyResearch({...fixture,metrics:{...metrics,latency:{...metrics.latency,candidate:2}}}).reasons.includes('REGRESSION:latency'));
assert.ok(qualifyResearch({...fixture,metrics:{...metrics,energy:undefined}}).reasons.includes('MISSING_METRIC:energy'));
console.log(JSON.stringify({evidenceClass:'SIMULATED',testsPassed:5,independentlyValidated:false,operationalPromotion:false}));
