// Research-only reference resilience; scalar synthetic calibration.
import assert from 'node:assert/strict';
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const median=a=>{const b=[...a].sort((x,y)=>x-y);return (b[(b.length-1)>>1]+b[b.length>>1])/2};
export function fuse(samples,refs){
 if(!Array.isArray(samples)||samples.length<5||samples.some(x=>!Number.isFinite(x)))return {status:'HOLD'};
 const groups=new Map();
 for(const r of refs??[]){if(typeof r.group==='string'&&Number.isFinite(r.value)){if(groups.has(r.group))return {status:'HOLD',reason:'DUPLICATE_REFERENCE_GROUP'};groups.set(r.group,r.value)}}
 if(groups.size<3)return {status:'HOLD',reason:'REFERENCE_QUORUM'};
 const values=[...groups.values()], center=median(values), good=values.filter(x=>Math.abs(x-center)<=.8);
 if(good.length<2)return {status:'HOLD',reason:'REFERENCE_DISAGREEMENT'};
 const reference=mean(good), m=median(samples), accepted=samples.filter(x=>Math.abs(x-m)<=2);
 if(accepted.length<5)return {status:'HOLD',reason:'SENSOR_CONSENSUS'};
 const sensor=mean(accepted), bias=sensor-reference;
 // Unknown common bias: do not blend biased samples into the reference.
 return {status:'RESEARCH_CANDIDATE',estimate:Math.abs(bias)>1.5?reference:(sensor+reference)/2,reference,biasIndicator:bias,uncertaintyCalibrated:false};
}
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
const results={};
for(const scenario of ['clean','mixed','corruptReference','missingReference','duplicateReference','commonReferenceBias']){
 const r=rng(48171);let err=0,refErr=0,n=0,holds=0;
 for(let i=0;i<2048;i++){
 const truth=r()*20-10,a=Array.from({length:7},()=>truth+(r()-.5)*2+(scenario==='mixed'?5:0));
 if(scenario==='mixed')a[i%7]+=30;
 let refs=Array.from({length:3},(_,j)=>({group:String(j),value:truth+(r()-.5)*.8}));
 if(scenario==='corruptReference')refs[i%3].value+=20;
 if(scenario==='missingReference')refs=refs.slice(0,1);
 if(scenario==='duplicateReference')refs[1].group=refs[0].group;
 if(scenario==='commonReferenceBias')for(const ref of refs)ref.value+=5;
 const o=fuse(a,refs);
 if(o.status==='HOLD'){holds++;continue}n++;err+=Math.abs(o.estimate-truth);refErr+=Math.abs(o.reference-truth);
 }
 results[scenario]={mae:n?err/n:null,referenceMae:n?refErr/n:null,coverage:n/2048,holds};
}
const gates={clean:results.clean.coverage===1&&results.clean.mae<results.clean.referenceMae,mixed:results.mixed.coverage===1&&results.mixed.mae<=1,corruptReference:results.corruptReference.coverage===1&&results.corruptReference.mae<=1,missingReference:results.missingReference.holds===2048,duplicateReference:results.duplicateReference.holds===2048,commonReferenceBias:results.commonReferenceBias.holds===2048||(results.commonReferenceBias.mae!==null&&results.commonReferenceBias.mae<=1)};
assert.equal(fuse([1,1,1,1,1],[]).status,'HOLD');
console.log(JSON.stringify({evidenceClass:'SIMULATED',independentlyValidated:false,operationalPromotion:false,results,gates,decision:Object.values(gates).every(Boolean)?'RESEARCH_CANDIDATE':'HOLD',limitations:['Reference group independence assumed, not authenticated','Common reference bias may be unobservable','No physical alignment or calibrated uncertainty']},null,2));
if(!Object.values(gates).every(Boolean))process.exitCode=1;
