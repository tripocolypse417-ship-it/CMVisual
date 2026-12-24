import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const median=a=>{const b=[...a].sort((x,y)=>x-y);return (b[(b.length-1)>>1]+b[b.length>>1])/2};
export function estimate(a,ref){
 if(!Array.isArray(a)||a.length<5||a.some(x=>!Number.isFinite(x)))return {status:'HOLD'};
 if(!ref||!Number.isFinite(ref.value)||ref.independent!==true)return {status:'HOLD',reason:'COMMON_BIAS_UNOBSERVABLE'};
 const m=median(a), good=a.filter(x=>Math.abs(x-m)<=2);
 if(good.length<5)return {status:'HOLD',reason:'INSUFFICIENT_CONSENSUS'};
 const center=mean(good);
 // Reference is a separate noisy observation, not evaluation truth.
 const bias=center-ref.value;
 return {status:'RESEARCH_CANDIDATE',estimate:Math.abs(bias)>1.5?ref.value:center,excluded:a.length-good.length,biasIndicator:bias,uncertaintyCalibrated:false};
}
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
const results={};
for(const scenario of ['clean','outlier','sharedBias','mixed','missingReference']){
 const r=rng(71239);let error=0,base=0,holds=0,n=0;const start=performance.now();
 for(let i=0;i<1024;i++){
 const truth=r()*20-10;
 const a=Array.from({length:7},()=>truth+(r()-.5)*2+(['sharedBias','mixed'].includes(scenario)?5:0));
 if(['outlier','mixed'].includes(scenario))a[i%7]+=30;
 const ref={value:truth+(r()-.5)*.8,independent:true};
 const o=estimate(a,scenario==='missingReference'?null:ref);
 base+=Math.abs(mean(a)-truth);
 if(o.status==='HOLD')holds++;else{n++;error+=Math.abs(o.estimate-truth);}
 }
 results[scenario]={mae:n?error/n:null,baselineMae:base/1024,holds,coverage:n/1024,elapsedMs:performance.now()-start};
}
const gates={clean:results.clean.coverage===1&&results.clean.mae<=results.clean.baselineMae*1.25,outlier:results.outlier.coverage===1&&results.outlier.mae<=results.outlier.baselineMae*.5,bias:results.sharedBias.coverage===1&&results.sharedBias.mae<=1,mixed:results.mixed.coverage===1&&results.mixed.mae<=1,missingReference:results.missingReference.holds===1024};
assert.equal(estimate([1,2],null).status,'HOLD');
console.log(JSON.stringify({evidenceClass:'SIMULATED',independentlyValidated:false,operationalPromotion:false,results,gates,decision:Object.values(gates).every(Boolean)?'RESEARCH_CANDIDATE':'HOLD',limitations:['Synthetic independent reference with assumed noise; provenance not authenticated','Fixed thresholds and scalar observations','No physical phase alignment or calibrated uncertainty']},null,2));
if(!Object.values(gates).every(Boolean))process.exitCode=1;
