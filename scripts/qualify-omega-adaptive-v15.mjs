import fs from 'node:fs';
import crypto from 'node:crypto';
const norm=v=>Math.hypot(...v),sub=(a,b)=>a.map((x,i)=>x-b[i]),median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
const domains=['optical','inertial','acoustic'];
function estimate(obs,previous){
 const unique=[];
 for(const o of obs){if(!o.position.every(Number.isFinite)||unique.some(x=>x.dependencies.some(k=>o.dependencies.includes(k))))continue;unique.push(o)}
 if(unique.length<3)return {state:'HOLD',reason:'INSUFFICIENT_DECLARED_INDEPENDENCE'};
 const center=[0,1,2].map(k=>median(unique.map(o=>o.position[k])));
 const residuals=unique.map(o=>({domain:o.domain,residualM:norm(sub(o.position,center))}));
 const suspect=residuals.filter(x=>x.residualM>.04).map(x=>x.domain);
 if(suspect.length>1)return {state:'HOLD',reason:'DISAGREEMENT',residuals};
 const step=previous?norm(sub(center,previous)):0;
 const mode=suspect.length?'ROBUST':'ADAPTIVE';
 const alpha=mode==='ROBUST'?.8:Math.min(.95,.35+step*15);
 const position=previous?previous.map((x,i)=>x+alpha*(center[i]-x)):center;
 return {state:'CONDITIONAL',position,mode,residuals,suspect,assumptions:['At most one faulty independent domain','Declared dependencies accurate'],operationalPromotion:false};
}
let seed=92731;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const scenarios=['clean','singleFault','sharedDependency','missing','twoFaults','commonBias','abruptMotion'];
const synthetic=scenarios.map(scenario=>{
 let previous=null,errors=[],baseline=[],holds=0,robust=0,adaptive=0,unsafe=0;
 for(let i=0;i<2048;i++){
 const truth=[i*.001+(scenario==='abruptMotion'&&i>=1024?.3:0),0,0];
 let obs=domains.map((domain,j)=>({domain,dependencies:[scenario==='sharedDependency'?'shared':domain],position:truth.map(x=>x+(rand()-.5)*.02+((scenario==='commonBias'||scenario==='singleFault'&&j===0&&i%7===0||scenario==='twoFaults'&&j<2)?.2:0))}));
 if(scenario==='missing')obs=obs.slice(0,2);
 const r=estimate(obs,previous);
 if(r.state==='HOLD'){holds++;previous=null;continue}
 previous=r.position;const error=norm(sub(r.position,truth));errors.push(error);
 baseline.push(norm(sub([0,1,2].map(k=>obs.reduce((s,o)=>s+o.position[k],0)/obs.length),truth)));
 if(error>.05)unsafe++;
 if(r.mode==='ROBUST')robust++;else adaptive++;
 }
 const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
 return {scenario,trials:2048,holds,conditionalEstimates:errors.length,maeM:mean(errors),matchedMeanBaselineMaeM:mean(baseline),over50mm:unsafe,robust,adaptive};
});
const path=process.argv[2];if(!path)throw Error('Provide V14 results JSON');
const raw=fs.readFileSync(path),d=JSON.parse(raw);
if(d.schema!=='waveradar.temporal-benchmark.v1')throw Error('Invalid V14 input');
console.log(JSON.stringify({schema:'waveradar.reciprocal-fusion.v1',inputSha256:crypto.createHash('sha256').update(raw).digest('hex'),sourceSha256:d.sourceSha256,syntheticEvidenceClass:'SIMULATED',synthetic,physical:{framesReported:d.physicalFrames,state:'HOLD',reason:'NO_SEPARATE_MODALITY_OBSERVATIONS'},decision:'HOLD',operationalPromotion:false,limitations:['Declared dependencies not authenticated','Consensus cannot detect common bias or majority corruption reliably','Simulated modalities are scalar-noise models in 3D, not sensor physics','Temporal smoothing can lag abrupt motion','No actual cross-modal acquisition or WIS integration']},null,2));
