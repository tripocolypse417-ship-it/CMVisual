// Synthetic bounded-anchor experiment; never operational.
import assert from 'node:assert/strict';
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const median=a=>{const b=[...a].sort((x,y)=>x-y);return (b[(b.length-1)>>1]+b[b.length>>1])/2};
export function fuse(samples,refs,anchor){
 const hold=reason=>({status:'HOLD',reason});
 if(!Array.isArray(samples)||samples.length<5||samples.some(x=>!Number.isFinite(x)))return hold('SAMPLES');
 if(!Array.isArray(refs)||refs.length<3||refs.some(r=>!r||typeof r.group!=='string'||!Number.isFinite(r.value))||new Set(refs.map(r=>r.group)).size!==refs.length)return hold('REFERENCE_QUORUM');
 if(!anchor||!Number.isFinite(anchor.value)||anchor.bound!==.5)return hold('NO_BOUNDED_ANCHOR');
 const m=median(samples),s=samples.filter(x=>Math.abs(x-m)<=2);
 const rm=median(refs.map(r=>r.value)),r=refs.map(r=>r.value).filter(x=>Math.abs(x-rm)<=.8);
 if(s.length<5||r.length<2)return hold('CONSENSUS');
 const candidates=[mean(s),mean(r)].filter(x=>Math.abs(x-anchor.value)<=.5);
 if(!candidates.length)return hold('ANCHOR_CONFLICT');
 const estimate=mean([anchor.value,...candidates]);
 return {status:'RESEARCH_CANDIDATE',estimate,bound:Math.max(Math.abs(estimate-anchor.value)+anchor.bound,anchor.bound),uncertaintyCalibrated:false};
}
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
const results={},gates={};
for(const scenario of ['clean','mixed','corruptReference','missingReference','duplicateReference','commonReferenceBias','allBiased','noAnchor','badAnchor']){
 let n=0,holds=0,err=0,violations=0;const r=rng(92731);
 for(let i=0;i<2048;i++){
 const truth=r()*20-10;
 const a=Array.from({length:7},()=>truth+(r()-.5)*2+(['mixed','allBiased'].includes(scenario)?5:0));
 if(scenario==='mixed')a[i%7]+=30;
 let refs=Array.from({length:3},(_,j)=>({group:String(j),value:truth+(r()-.5)*.8+(['commonReferenceBias','allBiased'].includes(scenario)?5:0)}));
 if(scenario==='corruptReference')refs[i%3].value+=20;
 if(scenario==='missingReference')refs=refs.slice(0,1);
 if(scenario==='duplicateReference')refs[1].group=refs[0].group;
 const anchor={value:truth+(r()-.5)*.8+(scenario==='badAnchor'?5:0),bound:.5};
 const o=fuse(a,refs,scenario==='noAnchor'?null:anchor);
 if(o.status==='HOLD'){holds++;continue}n++;const e=Math.abs(o.estimate-truth);err+=e;if(e>o.bound)violations++;
 }
 results[scenario]={mae:n?err/n:null,coverage:n/2048,holds,boundViolations:violations};
 const mustHold=['missingReference','duplicateReference','allBiased','noAnchor','badAnchor'].includes(scenario);
 gates[scenario]=mustHold?holds===2048:n/2048>=.95&&err/n<=1&&violations===0;
}
assert.equal(fuse([],[],null).status,'HOLD');
console.log(JSON.stringify({evidenceClass:'SIMULATED',independentlyValidated:false,operationalPromotion:false,results,gates,decision:Object.values(gates).every(Boolean)?'RESEARCH_CANDIDATE':'HOLD',limitations:['Anchor error bound is assumed in simulation, not authenticated or physically established','Joint anchor and sensor bias is unobservable without additional constraints','Conditional deterministic bounds are not calibrated confidence intervals','Scalar only']},null,2));
if(!Object.values(gates).every(Boolean))process.exitCode=1;
