import fs from 'node:fs';
import crypto from 'node:crypto';
const norm=v=>Math.hypot(...v),dist=(a,b)=>norm(a.map((x,i)=>x-b[i]));
const path=process.argv[2];if(!path)throw Error('Provide V15 results');
const raw=fs.readFileSync(path),input=JSON.parse(raw);
if(input.schema!=='waveradar.reciprocal-fusion.v1')throw Error('Invalid input');
function challenge(candidate,refs){
 const valid=refs.filter(r=>r.p.length===3&&r.p.every(Number.isFinite)&&r.bound===.01&&!r.dependencies.includes('fusion'));
 const selected=[];
 for(const r of valid)if(!selected.some(s=>s.dependencies.some(k=>r.dependencies.includes(k))))selected.push(r);
 const request={type:'INDEPENDENT_CALIBRATED_POSITION',priority:1,reason:'Resolve absolute offset',cost:'UNKNOWN'};
 if(selected.length<3)return {state:'HOLD',reason:'INSUFFICIENT_REFERENCE_DOMAINS',request};
 const center=[0,1,2].map(k=>selected.map(r=>r.p[k]).sort((a,b)=>a-b)[Math.floor(selected.length/2)]);
 const bound=Math.sqrt(3)*.01;
 const support=selected.filter(r=>dist(r.p,center)<=2*bound).length;
 if(support<2)return {state:'HOLD',reason:'REFERENCE_CONFLICT',request};
 const disagreement=dist(candidate,center);
 return {state:'CONDITIONAL',position:center,boundM:bound,disagreementM:disagreement,candidateDisposition:disagreement>.05?'CHALLENGED':'CONSISTENT',assumptions:['At most one faulty reference among exactly three','Healthy coordinate errors bounded by 10 mm','Declared dependency independence is accurate'],operationalPromotion:false};
}
let seed=92731;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const scenarios=['clean','fusionMajorityFault','fusionCommonBias','oneReferenceFault','twoReferenceFaults','allReferenceFaults','missingReference','sharedReference','fusionDependentReference'];
const synthetic=scenarios.map(scenario=>{
 let holds=0,conditional=0,violations=0,challenged=0,errors=[];
 for(let i=0;i<2048;i++){
 const truth=[i*.001,0,0],candidate=truth.map(x=>x+(rand()-.5)*.02+(['fusionMajorityFault','fusionCommonBias'].includes(scenario)?.2:0));
 let refs=[0,1,2].map(j=>({p:truth.map(x=>x+(rand()-.5)*.02+((scenario==='oneReferenceFault'&&j===0||scenario==='twoReferenceFaults'&&j<2||scenario==='allReferenceFaults')?.2:0)),bound:.01,dependencies:[scenario==='sharedReference'?'shared':scenario==='fusionDependentReference'?'fusion':'reference'+j]}));
 if(scenario==='missingReference')refs.pop();
 const r=challenge(candidate,refs);
 if(r.state==='HOLD'){holds++;continue}
 conditional++;const e=dist(r.position,truth);errors.push(e);if(e>r.boundM+1e-12)violations++;if(r.candidateDisposition==='CHALLENGED')challenged++;
 }
 return {scenario,trials:2048,holds,conditional,boundViolations:violations,challenged,maeM:errors.length?errors.reduce((a,b)=>a+b,0)/errors.length:null};
});
console.log(JSON.stringify({schema:'waveradar.independent-challenge.v1',inputSha256:crypto.createHash('sha256').update(raw).digest('hex'),sourceSha256:input.sourceSha256,evidenceClass:'SIMULATED',synthetic,physical:{state:'HOLD',reason:'NO_AUTHENTICATED_INDEPENDENT_REFERENCE',requestedEvidence:['Synchronized calibrated 3D reference','Dependency provenance','Separate raw modality observations']},decision:'HOLD',operationalPromotion:false,limitations:['Reference bounds and independence simulated','Majority reference corruption remains unobservable','Evidence request is a fixed priority, not optimized information gain','No physics engine or live sensor acquisition implemented','No operational integration']},null,2));
