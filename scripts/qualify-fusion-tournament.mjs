import fs from 'node:fs';
import assert from 'node:assert/strict';
const report=JSON.parse(fs.readFileSync(process.argv[2]??'tournament-research.json','utf8'));
assert.equal(report.evidenceClass,'SIMULATED');
assert.equal(report.independentlyValidated,false);
assert.equal(report.promotion,'PROHIBITED');
const scenarios=['clean','shared-bias','outlier','loss'], methods=['mean','median','robust'];
for(const split of ['development','evaluation']){
 const rows=report[split];assert.ok(Array.isArray(rows));assert.equal(rows.length,12);
 for(const scenario of scenarios)for(const method of methods){
  const matches=rows.filter(r=>r.scenario===scenario&&r.method===method);assert.equal(matches.length,1);
  const r=matches[0];assert.equal(r.trials,128);
  for(const k of ['available','unavailable','largeErrorCount'])assert.ok(Number.isInteger(r[k])&&r[k]>=0);
  assert.equal(r.available+r.unavailable,r.trials);assert.ok(r.largeErrorCount<=r.available);
  if(r.available){for(const k of ['mae','p95'])assert.ok(Number.isFinite(r[k])&&r[k]>=0);}
  else {assert.equal(r.mae,null);assert.equal(r.p95,null);}
  if(scenario==='loss')assert.equal(r.available,0);
 }
}
const comparisons=[];
for(const split of ['development','evaluation'])for(const scenario of scenarios.filter(s=>s!=='loss')){
 const rows=report[split],a=rows.find(r=>r.scenario===scenario&&r.method==='robust'),b=rows.find(r=>r.scenario===scenario&&r.method==='mean');
 const pass=a.available===128&&b.available===128&&a.largeErrorCount<=b.largeErrorCount&&a.mae<=b.mae*1.05&&a.p95<=b.p95*1.05;
 comparisons.push({split,scenario,pass});
}
console.log(JSON.stringify({evidenceClass:'SIMULATED',independentlyValidated:false,researchDecision:comparisons.every(c=>c.pass)?'ELIGIBLE_FOR_FURTHER_RESEARCH':'HOLD',operationalPromotion:'PROHIBITED',comparisons,limitations:['Illustrative 5% regression tolerance, not safety criteria','No independent physical evidence']},null,2));
