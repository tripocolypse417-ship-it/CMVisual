import fs from 'node:fs';
import crypto from 'node:crypto';
import {performance} from 'node:perf_hooks';
const norm=v=>Math.hypot(...v),sub=(a,b)=>a.map((x,i)=>x-b[i]),pct=(a,p)=>[...a].sort((x,y)=>x-y)[Math.max(0,Math.ceil(a.length*p)-1)]??null;
const modes=['raw','ema','adaptive','robust'];
function run(rows,mode){
 let prev=null,segment=null,times=[];
 const estimates=rows.map(r=>{
 const t=performance.now();
 if(!prev||segment!==r.segment||mode==='raw')prev=[...r.positionM];
 else {const e=sub(r.positionM,prev),n=norm(e);const a=mode==='ema'?.35:mode==='adaptive'?Math.min(.95,.2+n*12):.5;const scale=mode==='robust'?Math.min(1,.04/Math.max(n,1e-12)):1;prev=prev.map((x,i)=>x+a*scale*e[i]);}
 segment=r.segment;times.push(performance.now()-t);return [...prev];
 });
 return {estimates,p99SolverMs:pct(times,.99)};
}
let seed=92731;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const synthetic=['stationary','moving','outlier','gap'].map(scenario=>{
 const rows=Array.from({length:1024},(_,i)=>{const truth=[scenario==='stationary'?0:i*.001,0,0];return {truth,segment:scenario==='gap'&&i>=512?1:0,positionM:truth.map(x=>x+(rand()-.5)*.02+(scenario==='outlier'&&i%31===0?.2:0))}});
 return {scenario,results:modes.map(mode=>{const r=run(rows,mode),errors=r.estimates.map((v,i)=>norm(sub(v,rows[i].truth)));return {mode,maeM:errors.reduce((a,b)=>a+b,0)/errors.length,p95M:pct(errors,.95),p99SolverMs:r.p99SolverMs}})};
});
const path=process.argv[2];if(!path)throw Error('Provide V13 replay JSON');
const raw=fs.readFileSync(path),d=JSON.parse(raw),rows=d.replay;
if(d.schema!=='waveradar.spatial-replay.v1'||!Array.isArray(rows)||rows.length<2||rows.length>100000||rows.some((r,i)=>!Array.isArray(r.positionM)||r.positionM.length!==3||!r.positionM.every(Number.isFinite)||!Number.isFinite(r.tMs)||!Number.isInteger(r.segment)||(i&&(r.tMs<=rows[i-1].tMs||r.segment<rows[i-1].segment))))throw Error('Invalid replay');
const physical=modes.map(mode=>{const r=run(rows,mode),changes=r.estimates.map((v,i)=>norm(sub(v,rows[i].positionM)));return {mode,p95ChangeFromRawM:pct(changes,.95),endpointChangeFromRawM:changes.at(-1),p99SolverMs:r.p99SolverMs,trajectoryAccuracy:null}});
console.log(JSON.stringify({schema:'waveradar.temporal-benchmark.v1',inputSha256:crypto.createHash('sha256').update(raw).digest('hex'),sourceSha256:d.sourceSha256,syntheticEvidenceClass:'SIMULATED',synthetic,physicalEvidenceClass:'DERIVED',physical,physicalFrames:rows.length,selectedOperationalEstimator:null,decision:'HOLD',operationalPromotion:false,limitations:['Synthetic scenarios are illustrative, not independent qualification','Physical changes from raw are not accuracy or jitter reduction','Adaptive and robust filters are heuristic, not Kalman filters','No cross-modal observations or authenticated ground truth','Timing excludes ingestion and rendering']},null,2));
