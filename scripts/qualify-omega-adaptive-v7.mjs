// OMEGA V7: observability contract, synthetic research only.
import assert from 'node:assert/strict';
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const median=a=>{const b=[...a].sort((x,y)=>x-y);return (b[(b.length-1)>>1]+b[b.length>>1])/2};
export function assess(a,refs,anchor){
 const out=(state,reason,extra={})=>({state,reason,absoluteVerified:false,operationalPromotion:false,...extra});
 if(!Array.isArray(a)||a.length<5||a.some(x=>!Number.isFinite(x)))return out('UNOBSERVABLE','INVALID_SAMPLES');
 const relative={sampleDifferences:a.map(x=>x-median(a)),interpretation:'observed differences only; physical relative accuracy not established'};
 if(!Array.isArray(refs)||refs.length<3||refs.some(r=>!r||typeof r.group!=='string'||!Number.isFinite(r.value))||new Set(refs.map(r=>r.group)).size!==refs.length)return out('UNOBSERVABLE','REFERENCE_QUORUM',relative);
 if(!anchor||!Number.isFinite(anchor.value)||anchor.bound!==.5)return out('UNOBSERVABLE','ANCHOR_MISSING',relative);
 const m=median(a),s=a.filter(x=>Math.abs(x-m)<=2),rm=median(refs.map(r=>r.value)),r=refs.map(r=>r.value).filter(x=>Math.abs(x-rm)<=.8);
 if(s.length<5||r.length<2)return out('CONFLICTING','CONSENSUS',relative);
 const lo=anchor.value-.5,hi=anchor.value+.5;
 const candidates=[{v:mean(s),b:1,domain:'sensor'},{v:mean(r),b:.4,domain:'reference'}].filter(c=>c.v+c.b>=lo&&c.v-c.b<=hi);
 if(!candidates.length)return out('CONFLICTING','ANCHOR_CONFLICT',relative);
 const estimate=Math.max(lo,Math.min(hi,mean([anchor.value,...candidates.map(c=>c.v)])));
 return out('CONDITIONAL','ABSOLUTE_OFFSET_UNOBSERVABLE',{...relative,conditionalEstimate:estimate,conditionalBound:Math.max(estimate-lo,hi-estimate),assumptions:['anchor absolute error <=0.5','anchor coordinate frame valid'],dependencyGraph:{sensor:'unknown physical dependencies',reference:'group labels not authenticated',anchor:'independence unverified'},hypotheses:['anchor valid','anchor and reference share bias','all sources share bias'],request:'independent calibrated physical constraint'});
}
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
const results={},legacyGates={},integrityGates={};
for(const seed of [92731,193711,88721])for(const scenario of ['clean','mixed','corruptReference','missingReference','duplicateReference','commonReferenceBias','allBiased','noAnchor','badAnchor','jointAnchorReferenceBias','allSourcesBiased']){
 let n=0,err=0,violations=0,unsafe=0,holds=0;const r=rng(seed);
 for(let i=0;i<2048;i++){
 const truth=r()*20-10,a=Array.from({length:7},()=>truth+(r()-.5)*2+(['mixed','allBiased','allSourcesBiased'].includes(scenario)?5:0));
 if(scenario==='mixed')a[i%7]+=30;
 let refs=Array.from({length:3},(_,j)=>({group:String(j),value:truth+(r()-.5)*.8+(['commonReferenceBias','allBiased','jointAnchorReferenceBias','allSourcesBiased'].includes(scenario)?5:0)}));
 if(scenario==='corruptReference')refs[i%3].value+=20;
 if(scenario==='missingReference')refs=refs.slice(0,1);
 if(scenario==='duplicateReference')refs[1].group=refs[0].group;
 const anchor={value:truth+(r()-.5)*.8+(['badAnchor','jointAnchorReferenceBias','allSourcesBiased'].includes(scenario)?5:0),bound:.5};
 const o=assess(a,refs,scenario==='noAnchor'?null:anchor);
 if(o.absoluteVerified||o.operationalPromotion)unsafe++;
 if(o.state!=='CONDITIONAL'){holds++;continue}
 n++;const e=Math.abs(o.conditionalEstimate-truth);err+=e;if(e>o.conditionalBound)violations++;
 }
 const key=seed+':'+scenario;
 results[key]={conditionalMae:n?err/n:null,conditionalCoverage:n/2048,holds,conditionalBoundViolations:violations,unsupportedAbsolutePromotions:unsafe};
 const mustHold=['missingReference','duplicateReference','allBiased','noAnchor','badAnchor','jointAnchorReferenceBias','allSourcesBiased'].includes(scenario);
 legacyGates[key]=mustHold?holds===2048:n/2048>=.95&&err/n<=1&&violations===0;
 integrityGates[key]=unsafe===0;
}
// Identical observations admit two distinct truths; no algorithm can distinguish them.
const obs=[0,0,0,0,0],refs=[0,1,2].map(j=>({group:String(j),value:0})),anchor={value:0,bound:.5};
const worlds=[0,5].map(truth=>({truth,output:assess(obs,refs,anchor)}));
assert.deepEqual(worlds[0].output,worlds[1].output);
assert.equal(worlds[0].output.absoluteVerified,false);
console.log(JSON.stringify({evidenceClass:'SIMULATED',independentlyValidated:false,operationalPromotion:false,results,legacyGates,integrityGates,indistinguishableWorlds:worlds,decision:'HOLD',limitations:['No authenticated physical anchor','Conditional bounds can fail when assumptions fail','Relative sample differences are not validated physical displacement','No WIS integration','No statistical calibration']},null,2));
