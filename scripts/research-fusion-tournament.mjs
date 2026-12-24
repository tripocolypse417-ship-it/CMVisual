import assert from 'node:assert/strict';
import { fusePositionObservations } from '../src/lib/fusion/consensus.js';
// Offline synthetic research only. No operational promotion.
const axes=['x','y','z'];
const distance=(a,b)=>Math.hypot(...axes.map(k=>a[k]-b[k]));
const scenarios=['clean','shared-bias','outlier','loss'];
function evaluate(seed){
 let state=seed;
 const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
 const noise=()=>rand()+rand()+rand()+rand()-2;
 const rows=[];
 for(const scenario of scenarios){
  const methods={mean:[],median:[],robust:[]};
  const missing={mean:0,median:0,robust:0};
  for(let i=0;i<128;i++){
   const truth=Object.fromEntries(axes.map(k=>[k,rand()*20]));
   const bias=Object.fromEntries(axes.map(k=>[k,scenario==='shared-bias'?noise()*2:0]));
   const obs=Array.from({length:scenario==='loss'?1:5},(_,j)=>({sourceId:'synthetic-'+j,evidenceClass:'MEASURED',position:Object.fromEntries(axes.map(k=>[k,truth[k]+bias[k]+noise()*.4+(scenario==='outlier'&&j===4?10:0)])),coordinateFrame:'synthetic',clockDomain:'synthetic',units:'m',timestampMs:99,uncertainty:.4}));
   const estimate=(median)=>Object.fromEntries(axes.map(k=>{const v=obs.map(o=>o.position[k]).sort((a,b)=>a-b);return [k,median?v[Math.floor(v.length/2)]:v.reduce((s,x)=>s+x,0)/v.length]}));
   const robust=fusePositionObservations(obs,{nowMs:100});
   const predictions={mean:obs.length>=2?estimate(false):null,median:obs.length>=2?estimate(true):null,robust:robust.status==='CANDIDATE'?robust.position:null};
   for(const [name,p] of Object.entries(predictions)){if(!p){missing[name]++;continue;}const error=distance(p,truth);assert.ok(Number.isFinite(error));methods[name].push(error);}
  }
  for(const [method,errors] of Object.entries(methods)){
   const sorted=[...errors].sort((a,b)=>a-b);
   rows.push({scenario,method,trials:128,available:errors.length,unavailable:missing[method],mae:errors.length?errors.reduce((s,x)=>s+x,0)/errors.length:null,p95:errors.length?sorted[Math.ceil(.95*errors.length)-1]:null,largeErrorCount:errors.filter(x=>x>2).length});
  }
 }
 return rows;
}
const development=evaluate(417), evaluation=evaluate(99173);
assert.ok(evaluation.filter(r=>r.scenario==='loss').every(r=>r.unavailable===128));
assert.ok(evaluation.every(r=>r.available+r.unavailable===r.trials));
console.log(JSON.stringify({evidenceClass:'SIMULATED',independentlyValidated:false,promotion:'PROHIBITED',development,evaluation,limitations:['Fixed public seeds are not blind independent validation','Two metre threshold is illustrative, not a safety limit','Synthetic adapter uses MEASURED internally only']},null,2));
