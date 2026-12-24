import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const legacy=spawnSync(process.execPath,[fileURLToPath(new URL('./qualify-omega-adaptive-v7.mjs',import.meta.url))],{encoding:'utf8'});
if(legacy.status!==0)throw Error('V7 execution failed');
const previous=JSON.parse(legacy.stdout);
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
// Discrete hypothesis model; measurement independence and bounds are synthetic assumptions.
const actions=[{id:'repeat',cost:1,bound:.5,predict:h=>h.truth+h.bias},{id:'relative',cost:1,bound:.2,predict:h=>0},{id:'external',cost:3,bound:.25,predict:h=>h.truth}];
function choose(hs,available,budget){
 return actions.filter(a=>available.includes(a.id)&&a.cost<=budget).map(a=>{
 let separated=0;for(let i=0;i<hs.length;i++)for(let j=i+1;j<hs.length;j++)if(Math.abs(a.predict(hs[i])-a.predict(hs[j]))>2*a.bound)separated++;
 return {a,score:separated/a.cost};
 }).filter(x=>x.score>0).sort((x,y)=>y.score-x.score||x.a.cost-y.a.cost)[0]?.a;
}
function solve(observed,available,budget,measure){
 let hs=[{truth:observed,bias:0},{truth:observed-5,bias:5},{truth:observed+5,bias:-5}],trace=[];
 while(hs.length>1){
 const a=choose(hs,available,budget);if(!a)break;
 const v=measure(a);budget-=a.cost;available=available.filter(x=>x!==a.id);
 if(!Number.isFinite(v))return {state:'HOLD',trace,reason:'INVALID_MEASUREMENT'};
 hs=hs.filter(h=>Math.abs(a.predict(h)-v)<=a.bound);
 trace.push({action:a.id,value:v,remaining:hs.length,cost:a.cost});
 }
 return {state:hs.length===1?'CONDITIONAL':'HOLD',estimate:hs.length===1?hs[0].truth:null,trace,absoluteVerified:false,operationalPromotion:false,assumptions:['truth in discrete hypothesis set','external measurement bound and independence assumed']};
}
let seed=81271;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
const results={},gates={};
for(const scenario of ['clean','positiveBias','negativeBias','noExternal','budgetLimited','invalidExternal','outOfModel','corruptedExternal']){
 let resolved=0,wrong=0,holds=0,cost=0;
 for(let i=0;i<2048;i++){
 const truth=random()*20-10,bias=scenario==='positiveBias'?5:scenario==='negativeBias'?-5:scenario==='outOfModel'?2:0;
 const o=solve(truth+bias,scenario==='noExternal'?['repeat','relative']:['repeat','relative','external'],scenario==='budgetLimited'?2:3,a=>scenario==='invalidExternal'?NaN:truth+(scenario==='corruptedExternal'?5:0)+(random()-.5)*.4);
 cost+=o.trace.reduce((s,t)=>s+t.cost,0);
 if(o.state==='CONDITIONAL'){resolved++;if(Math.abs(o.estimate-truth)>.25)wrong++;}else holds++;
 assert.notEqual(o.absoluteVerified,true);
 }
 results[scenario]={resolved,wrong,holds,meanCost:cost/2048};
 gates[scenario]=['clean','positiveBias','negativeBias'].includes(scenario)?resolved===2048&&wrong===0:holds===2048;
}
console.log(JSON.stringify({evidenceClass:'SIMULATED',independentlyValidated:false,operationalPromotion:false,legacyGates:previous.legacyGates,legacyIntegrityGates:previous.integrityGates,results,gates,decision:'HOLD',limitations:['Discrete hypotheses only; not a continuous physical solver','External measurement independence assumed; corrupted external can select wrong hypothesis','No hardware acquisition or WIS integration','Cost is synthetic units, not measured energy or latency']},null,2));
