import fs from 'node:fs';
import crypto from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const p=spawnSync(process.execPath,[fileURLToPath(new URL('./qualify-omega-adaptive-v10.mjs',import.meta.url))],{encoding:'utf8'});
if(p.status!==0)throw Error('V10 failed');
const legacy=JSON.parse(p.stdout);
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
function evaluate(d){
 const hold=reason=>({state:'HOLD',reason});
 if(!d||d.units!=='m'||typeof d.frame!=='string'||!d.frame||!Array.isArray(d.samples)||d.samples.length<2)return hold('EXPLICIT_METRIC_TRAJECTORY_REQUIRED');
 let last=-Infinity,errors=[],times=[],steps=[];
 for(const s of d.samples){
 const start=performance.now();
 if(!s||!Number.isFinite(s.tMs)||s.tMs<=last||!vec(s.estimate)||!vec(s.reference)||!Number.isFinite(s.referenceUncertaintyM)||s.referenceUncertaintyM<0||s.referenceUncertaintyM>.02||!Number.isFinite(s.referenceTMs)||Math.abs(s.tMs-s.referenceTMs)>10)return hold('INVALID_OR_UNALIGNED_SAMPLE');
 errors.push(distance(s.estimate,s.reference)+s.referenceUncertaintyM);
 if(last!==-Infinity)steps.push(distance(s.estimate,steps.previous)/(s.tMs-last)*1000);
 steps.previous=s.estimate;last=s.tMs;times.push(performance.now()-start);
 }
 const percentile=(a,q)=>[...a].sort((x,y)=>x-y)[Math.ceil(q*a.length)-1];
 return {state:'CONDITIONAL_REVIEW',samples:errors.length,maxConservativeErrorM:Math.max(...errors),p95ConservativeErrorM:percentile(errors,.95),p99EvaluationMs:percentile(times,.99),maxObservedSpeedMps:Math.max(...steps),accuracyTargetMet:errors.every(e=>e<=.1),referenceIndependenceVerified:false,operationalPromotion:false};
}
const base={units:'m',frame:'synthetic',samples:[0,1,2].map(i=>({tMs:i*1000,referenceTMs:i*1000,estimate:[i+.01,0,0],reference:[i,0,0],referenceUncertaintyM:.01}))};
const tests={healthy:evaluate(base),wrongUnits:evaluate({...base,units:'ft'}),missingReference:evaluate({...base,samples:base.samples.map(({reference,...s})=>s)}),clockMismatch:evaluate({...base,samples:base.samples.map(s=>({...s,referenceTMs:s.tMs+100}))}),largeError:evaluate({...base,samples:base.samples.map(s=>({...s,estimate:[100,0,0]}))})};
const gates={healthy:tests.healthy.accuracyTargetMet===true,wrongUnits:tests.wrongUnits.state==='HOLD',missingReference:tests.missingReference.state==='HOLD',clockMismatch:tests.clockMismatch.state==='HOLD',largeError:tests.largeError.accuracyTargetMet===false};
let input={state:'HOLD',reason:'NO_PHYSICAL_EXPORT'};
if(process.argv[2]){const raw=fs.readFileSync(process.argv[2]);try{input={sha256:digest(raw),evidenceClass:'USER_SUPPLIED_UNVERIFIED',...evaluate(JSON.parse(raw))}}catch(e){input={sha256:digest(raw),state:'HOLD',reason:'INVALID_JSON'}}}
console.log(JSON.stringify({evidenceClass:'SIMULATED_TESTS_AND_OPTIONAL_UNVERIFIED_INPUT',independentlyValidated:false,operationalPromotion:false,legacy:{...legacy.legacy,v10:legacy.gates},tests,gates,input,decision:'HOLD',limitations:['Requires normalized paired metric trajectory; does not convert raw Android IMU into position','Reference independence and calibration not authenticated','Evaluation latency is not fusion latency','No live acquisition, temporal estimator or WIS integration']},null,2));
