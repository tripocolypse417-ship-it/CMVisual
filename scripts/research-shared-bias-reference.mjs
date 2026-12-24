import assert from 'node:assert/strict';
// Synthetic shared-bias correction with an independent reference channel.
let state=99173;
const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
const noise=()=>rand()+rand()+rand()+rand()-2;
const rows=[];
for(const mode of ['independent-reference','contaminated-reference','missing-reference']){
 let raw=0,corrected=0,abstained=0;
 for(let i=0;i<1024;i++){
  const truth=rand()*20,bias=noise()*2;
  const mean=Array.from({length:5},()=>truth+bias+noise()*.4).reduce((s,x)=>s+x,0)/5;
  const reference=mode==='independent-reference'?bias+noise()*.2:null;
  // Contaminated or missing reference is explicitly ineligible; no inferred independence.
  const estimate=reference===null?(abstained++,mean):mean-reference;
  raw+=(mean-truth)**2;corrected+=(estimate-truth)**2;
 }
 rows.push({mode,trials:1024,rawMSE:raw/1024,correctedMSE:corrected/1024,correctionAbstentions:abstained});
}
assert.ok(rows[0].correctedMSE<rows[0].rawMSE);
assert.ok(rows.slice(1).every(r=>r.correctionAbstentions===1024&&r.rawMSE===r.correctedMSE));
console.log(JSON.stringify({evidenceClass:'SIMULATED',independentlyValidated:false,operationalPromotion:'PROHIBITED',rows,limitations:['Independent reference directly observes shared bias in this model','Reference eligibility supplied by fixture, not discovered','Fallback retains uncorrected estimate, not verified position']},null,2));
