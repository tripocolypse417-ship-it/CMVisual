// V6 conditional interval fusion, synthetic research only.
import assert from 'node:assert/strict';
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const median=a=>{const b=[...a].sort((x,y)=>x-y);return (b[(b.length-1)>>1]+b[b.length>>1])/2};
export function fuse(a,refs,anchor){
 const hold=reason=>({status:'HOLD',reason});
 if(!Array.isArray(a)||a.length<5||a.some(x=>!Number.isFinite(x)))return hold('SAMPLES');
 if(!Array.isArray(refs)||refs.length<3||refs.some(r=>!r||typeof r.group!=='string'||!Number.isFinite(r.value))||new Set(refs.map(r=>r.group)).size!==refs.length)return hold('REFERENCE_QUORUM');
 if(!anchor||!Number.isFinite(anchor.value)||anchor.bound!==.5)return hold('ANCHOR');
 const m=median(a),s=a.filter(x=>Math.abs(x-m)<=2),rm=median(refs.map(r=>r.value)),r=refs.map(r=>r.value).filter(x=>Math.abs(x-rm)<=.8);
 if(s.length<5||r.length<2)return hold('CONSENSUS');
 // Conditional intervals: sensor error <=1, reference error <=.4 in healthy synthetic model.
 const lo=anchor.value-.5,hi=anchor.value+.5;
 const candidates=[{v:mean(s),b:1},{v:mean(r),b:.4}].filter(c=>c.v+c.b>=lo&&c.v-c.b<=hi);
 if(!candidates.length)return hold('ANCHOR_CONFLICT');
 const estimate=Math.max(lo,Math.min(hi,mean([anchor.value,...candidates.map(c=>c.v)])));
 return {status:'RESEARCH_CANDIDATE',estimate,bound:Math.max(estimate-lo,hi-estimate),uncertaintyCalibrated:false};
}
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
const results={},gates={};
for(const seed of [92731,193711,88721])for(const scenario of ['clean','mixed','corruptReference','missingReference','duplicateReference','commonReferenceBias','allBiased','noAnchor','badAnchor','jointAnchorReferenceBias','allSourcesBiased']){
 let n=0,holds=0,err=0,violations=0;const r=rng(seed);
 for(let i=0;i<2048;i++){
 const truth=r()*20-10,a=Array.from({length:7},()=>truth+(r()-.5)*2+(['mixed','allBiased','allSourcesBiased'].includes(scenario)?5:0));
 if(scenario==='mixed')a[i%7]+=30;
 let refs=Array.from({length:3},(_,j)=>({group:String(j),value:truth+(r()-.5)*.8+(['commonReferenceBias','allBiased','jointAnchorReferenceBias','allSourcesBiased'].includes(scenario)?5:0)}));
 if(scenario==='corruptReference')refs[i%3].value+=20;
 if(scenario==='missingReference')refs=refs.slice(0,1);
 if(scenario==='duplicateReference')refs[1].group=refs[0].group;
 const anchor={value:truth+(r()-.5)*.8+(['badAnchor','jointAnchorReferenceBias','allSourcesBiased'].includes(scenario)?5:0),bound:.5};
 const o=fuse(a,refs,scenario==='noAnchor'?null:anchor);
 if(o.status==='HOLD'){holds++;continue}n++;const e=Math.abs(o.estimate-truth);err+=e;if(e>o.bound)violations++;
 }
 const key=seed+':'+scenario;
 results[key]={mae:n?err/n:null,coverage:n/2048,holds,boundViolations:violations};
 const mustHold=['missingReference','duplicateReference','allBiased','noAnchor','badAnchor','jointAnchorReferenceBias','allSourcesBiased'].includes(scenario);
 gates[key]=mustHold?holds===2048:n/2048>=.95&&err/n<=1&&violations===0;
}
assert.equal(fuse([],[],null).status,'HOLD');
console.log(JSON.stringify({evidenceClass:'SIMULATED',independentlyValidated:false,operationalPromotion:false,results,gates,decision:Object.values(gates).every(Boolean)?'RESEARCH_CANDIDATE':'HOLD',limitations:['Bounds conditional on synthetic anchor validity','Joint bias is unobservable without external constraints','Fixed seeds are not blind validation','Scalar only']},null,2));
if(!Object.values(gates).every(Boolean))process.exitCode=1;
