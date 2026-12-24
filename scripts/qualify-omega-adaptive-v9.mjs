import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const p=spawnSync(process.execPath,[fileURLToPath(new URL('./qualify-omega-adaptive-v8.mjs',import.meta.url))],{encoding:'utf8'});
if(p.status!==0)throw Error('V8 failed');
const legacy=JSON.parse(p.stdout);
export function solve(observed,measurements,budget=3){
 const hold=reason=>({state:'HOLD',reason,absoluteVerified:false,operationalPromotion:false});
 if(!Number.isFinite(observed)||!Array.isArray(measurements)||budget<3||measurements.length!==3)return hold('QUORUM');
 if(measurements.some(m=>!m||typeof m.domain!=='string'||!m.domain||!Number.isFinite(m.value)||m.bound!==.25)||new Set(measurements.map(m=>m.domain)).size!==3)return hold('INVALID_OR_DEPENDENT');
 // At most one faulty domain: retain union of all pairwise intersections.
 const intervals=[];
 for(let i=0;i<3;i++)for(let j=i+1;j<3;j++){
 const a=measurements[i],b=measurements[j],lo=Math.max(a.value-a.bound,b.value-b.bound),hi=Math.min(a.value+a.bound,b.value+b.bound);
 if(lo<=hi)intervals.push([lo,hi]);
 }
 if(!intervals.length)return hold('NO_COMPATIBLE_PAIR');
 const lo=Math.min(...intervals.map(x=>x[0])),hi=Math.max(...intervals.map(x=>x[1]));
 if(hi-lo>.5+1e-10)return hold('AMBIGUOUS');
 const estimate=(lo+hi)/2;
 return {state:'CONDITIONAL',estimate,bias:observed-estimate,bound:(hi-lo)/2,absoluteVerified:false,operationalPromotion:false,assumptions:['at most one faulty independent domain','healthy errors bounded by 0.25','domain labels not authenticated']};
}
let seed=9917;const r=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
const results={},gates={};
for(const scenario of ['clean','continuousBias','singleFault','subtleFault','missing','duplicate','budget','invalid','twoFaults','allFaults']){
 let resolved=0,wrong=0,holds=0,violations=0;
 for(let i=0;i<2048;i++){
 const truth=r()*20-10,bias=(r()-.5)*20;
 let m=Array.from({length:3},(_,j)=>({domain:String(j),value:truth+(r()-.5)*.4,bound:.25}));
 if(scenario==='singleFault')m[i%3].value+=5;
 if(scenario==='subtleFault')m[i%3].value+=.35;
 if(scenario==='missing')m.pop();
 if(scenario==='duplicate')m[1].domain=m[0].domain;
 if(scenario==='invalid')m[0].value=NaN;
 if(scenario==='twoFaults'){m[0].value+=5;m[1].value+=5;}
 if(scenario==='allFaults')m.forEach(x=>x.value+=5);
 const o=solve(truth+(scenario==='clean'?0:bias),m,scenario==='budget'?2:3);
 if(o.state==='HOLD'){holds++;continue}
 resolved++;const e=Math.abs(o.estimate-truth);if(e>.25+1e-10)wrong++;if(e>o.bound+1e-10)violations++;
 }
 results[scenario]={resolved,holds,wrong,boundViolations:violations,coverage:resolved/2048};
 gates[scenario]=['clean','continuousBias','singleFault','subtleFault'].includes(scenario)?resolved/2048>=.95&&wrong===0&&violations===0:holds===2048;
}
console.log(JSON.stringify({evidenceClass:'SIMULATED',independentlyValidated:false,operationalPromotion:false,legacyGates:legacy.legacyGates,legacyIntegrityGates:legacy.legacyIntegrityGates,v8Gates:legacy.gates,results,gates,decision:'HOLD',limitations:['One-fault guarantee conditional on actual independent domains and bounded healthy errors','Two correlated faults can defeat quorum','No authenticated provenance, temporal model, hardware or WIS integration','Fixed synthetic budget, not adaptive scheduling']},null,2));
