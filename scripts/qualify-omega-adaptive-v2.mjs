import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
const median=a=>{const b=[...a].sort((x,y)=>x-y);return (b[(b.length-1)>>1]+b[b.length>>1])/2};
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const algorithms={mean,median,trimmed:a=>mean([...a].sort((x,y)=>x-y).slice(1,-1)),robust:a=>{const m=median(a),d=Math.max(.01,median(a.map(x=>Math.abs(x-m))));return mean(a.filter(x=>Math.abs(x-m)<=3*d))}};
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
function dataset(seed,scenario){const r=rng(seed);return Array.from({length:512},()=>{const truth=r()*20-10;const a=Array.from({length:7},()=>truth+(r()-.5)*2);if(scenario==='outlier')a[0]+=30;if(scenario==='sharedBias')for(let i=0;i<a.length;i++)a[i]+=5;return {truth,a}})}
function evaluate(rows,fn){let sum=0,max=0;const start=performance.now();for(const {truth,a} of rows){const e=Math.abs(fn(a)-truth);assert(Number.isFinite(e));sum+=e;max=Math.max(max,e)}return {mae:sum/rows.length,maxError:max,elapsedMs:performance.now()-start}}
const scenarios=['clean','outlier','sharedBias'];
const training=Object.fromEntries(Object.entries(algorithms).map(([name,fn])=>[name,scenarios.map(s=>evaluate(dataset(17,s),fn))]));
const score=name=>Math.max(...training[name].map(x=>x.mae));
const selected=Object.keys(algorithms).sort((a,b)=>score(a)-score(b))[0];
const evaluation=Object.fromEntries(scenarios.map(s=>[s,Object.fromEntries(Object.entries(algorithms).map(([name,fn])=>[name,evaluate(dataset(98321,s),fn)]))]));
const gates={outlierImprovement:evaluation.outlier[selected].mae<=evaluation.outlier.mean.mae*.5,cleanNonRegression:evaluation.clean[selected].mae<=evaluation.clean.mean.mae*1.25,sharedBiasAbsoluteError:evaluation.sharedBias[selected].mae<=1};
const report={evidenceClass:'SIMULATED',independentlyValidated:false,operationalPromotion:false,selected,training,evaluation,gates,decision:Object.values(gates).every(Boolean)?'RESEARCH_CANDIDATE':'HOLD',limitations:['Fixed synthetic seeds are not blind independent validation','Scalar samples only; no physical alignment or calibrated uncertainty','Shared bias requires independent evidence']};
console.log(JSON.stringify(report,null,2));
if(report.decision==='HOLD')process.exitCode=1;
