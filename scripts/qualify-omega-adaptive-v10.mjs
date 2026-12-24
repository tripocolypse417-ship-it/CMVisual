import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
const p=spawnSync(process.execPath,[fileURLToPath(new URL('./qualify-omega-adaptive-v9.mjs',import.meta.url))],{encoding:'utf8'});
if(p.status!==0)throw Error('V9 failed');
const legacy=JSON.parse(p.stdout);
export function solve(ms,f,budget){
 const hold=reason=>({state:'HOLD',reason,absoluteVerified:false,operationalPromotion:false});
 if(!Number.isInteger(f)||f<0||f>4||!Number.isFinite(budget)||!Array.isArray(ms))return hold('INPUT');
 const n=2*f+1;
 if(ms.length<n||budget<n)return hold('NEED_MORE_DOMAINS');
 const seen=new Set(),selected=[];
 for(const m of ms){
 if(!m||!Array.isArray(m.xyz)||m.xyz.length!==3||m.xyz.some(x=>!Number.isFinite(x))||m.bound!==.25||!Array.isArray(m.dependencies)||!m.dependencies.length||m.dependencies.some(d=>typeof d!=='string'||!d))return hold('INVALID');
 if(m.dependencies.some(d=>seen.has(d)))continue;
 m.dependencies.forEach(d=>seen.add(d));selected.push(m);
 if(selected.length===n)break;
 }
 if(selected.length<n)return hold('DEPENDENCY_QUORUM');
 const xyz=[0,1,2].map(k=>selected.map(m=>m.xyz[k]).sort((a,b)=>a-b)[f]);
 return {state:'CONDITIONAL',xyz,axisBound:.25,euclideanBound:Math.sqrt(3)*.25,absoluteVerified:false,operationalPromotion:false,assumptions:['at most f faulty selected domains','healthy axis errors <= .25','declared dependencies complete and truthful'],selected:n};
}
let seed=98712;const r=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
const results={},gates={};
for(const f of [1,2,3,4])for(const scenario of ['healthy','withinFaultBudget','sharedDependency','missing','overFaultBudget','allFaults']){
 let resolved=0,holds=0,wrong=0,msTotal=0;const n=2*f+1;
 for(let i=0;i<512;i++){
 const truth=Array.from({length:3},()=>r()*20-10);
 const faults=scenario==='withinFaultBudget'?f:scenario==='overFaultBudget'?f+1:scenario==='allFaults'?n:0;
 const m=Array.from({length:n},(_,j)=>({dependencies:[scenario==='sharedDependency'?'shared':String(j)],bound:.25,xyz:truth.map(x=>x+(r()-.5)*.4+(j<faults?5:0))}));
 if(scenario==='missing')m.pop();
 const t=performance.now(),o=solve(m,f,n);msTotal+=performance.now()-t;
 if(o.state==='HOLD'){holds++;continue}resolved++;
 if(o.xyz.some((x,k)=>Math.abs(x-truth[k])>.25+1e-10))wrong++;
 }
 const key=f+':'+scenario;
 results[key]={resolved,holds,wrong,meanSolverMs:msTotal/512};
 gates[key]=['healthy','withinFaultBudget'].includes(scenario)?resolved===512&&wrong===0:holds===512;
}
console.log(JSON.stringify({evidenceClass:'SIMULATED',independentlyValidated:false,operationalPromotion:false,legacy:{v7Numerical:legacy.legacyGates,v7Integrity:legacy.legacyIntegrityGates,v8:legacy.v8Gates,v9:legacy.gates},results,gates,decision:'HOLD',limitations:['Coordinate median guarantee conditional on declared fault budget and healthy bounds','Dependencies self-declared; greedy selection not optimal','No temporal fusion, authenticated provenance, physical acquisition or WIS integration','Timing measures solver only on executing device']},null,2));
