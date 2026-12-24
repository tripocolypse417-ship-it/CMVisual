import fs from 'node:fs';
import crypto from 'node:crypto';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function project(d,sourceDigest){
 if(d.schema!=='waveradar.spatial-replay.v1'||!Array.isArray(d.replay)||!d.replay.length||d.replay.length>100000||! /^[a-f0-9]{64}$/.test(d.sourceSha256)||d.units!=='m'||d.frame!=='WEBXR_LOCAL_TRANSLATED')throw Error('Invalid replay contract');
 const events=d.replay.map((r,i)=>{
 if(!Number.isInteger(r.sourceFrame)||!Number.isFinite(r.tMs)||!Array.isArray(r.positionM)||r.positionM.length!==3||!r.positionM.every(Number.isFinite)||!Array.isArray(r.orientationXyzw)||r.orientationXyzw.length!==4||!r.orientationXyzw.every(Number.isFinite)||Math.abs(Math.hypot(...r.orientationXyzw)-1)>.01||!Number.isInteger(r.segment)||r.segment<0||r.evidenceClass!=='DERIVED'||r.absoluteUncertaintyM!==null||(i&&(r.tMs<=d.replay[i-1].tMs||r.sourceFrame<=d.replay[i-1].sourceFrame||r.segment<d.replay[i-1].segment)))throw Error('Invalid frame');
 const gap=i>0&&r.tMs-d.replay[i-1].tMs>100;
 if(gap&&(r.segment===d.replay[i-1].segment||r.quality!=='GAP_BOUNDARY'))throw Error('Unmarked gap');
 return {id:hash(sourceDigest+':'+r.sourceFrame),tMs:r.tMs,positionM:r.positionM,orientationXyzw:r.orientationXyzw,segment:r.segment,quality:gap?'GAP_BOUNDARY':'POSE_REPORTED',evidenceClass:'DERIVED',integrity:'UNVERIFIED',absoluteUncertaintyM:null,operationalPromotion:false};
 });
 return {schema:'waveradar.shared-evidence.v1',sourceDigest,claimedOriginalDigest:d.sourceSha256,frame:d.frame,units:'m',events,views:{wis:{mode:'RESEARCH_REPLAY',eventIds:events.map(e=>e.id),incidentAddress:null},guardianX:{mode:'OFFLINE_REVIEW_ONLY',navigationEnabled:false},lab:{mode:'CONDITIONAL_REVIEW',independentlyValidated:false}},decision:'HOLD',operationalPromotion:false};
}
const path=process.argv[2];if(!path)throw Error('Provide V13 replay JSON');
const raw=fs.readFileSync(path),d=JSON.parse(raw),digest=hash(raw),out=project(d,digest);
const tests=[];
for(const [name,mutate] of [['duplicateFrame',x=>x.replay[1].sourceFrame=x.replay[0].sourceFrame],['invalidPosition',x=>x.replay[0].positionM=[null,0,0]],['simulatedFrame',x=>x.replay[0].evidenceClass='SIMULATED'],['invalidUnits',x=>x.units='ft'],['invalidQuaternion',x=>x.replay[0].orientationXyzw=[0,0,0,0]]]){
 const x=structuredClone(d);mutate(x);let rejected=false;try{project(x,digest)}catch{rejected=true}tests.push({name,passed:rejected});
}
out.tests=tests;out.limitations=['Local projection only; not wired to WIS or Guardian X UI','Digest identifies supplied bytes, does not authenticate original capture','No live ingestion, persistent ledger, or independent validation','No incident address inferred'];console.log(JSON.stringify(out,null,2));
