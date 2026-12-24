import fs from 'node:fs';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const path=process.argv[2];if(!path)throw Error('Provide original WebXR export');
const raw=fs.readFileSync(path),sha256=crypto.createHash('sha256').update(raw).digest('hex');
const p=spawnSync(process.execPath,[fileURLToPath(new URL('./qualify-omega-adaptive-v12.mjs',import.meta.url)),path],{encoding:'utf8'});
if(p.status!==0)throw Error('V12 execution failed');
const audit=JSON.parse(p.stdout);
if(audit.sha256!==sha256||audit.state!=='CONDITIONAL_REVIEW'){console.log(JSON.stringify({decision:'HOLD',reason:'SOURCE_GATE',audit}));process.exit(0)}
const d=JSON.parse(raw),frames=d.frames.slice(d.startIndex,d.finishIndex+1);
const norm=v=>Math.hypot(...v);
const delta=(a,b)=>a.map((x,i)=>x-b[i]);
const origin=audit.start.mean;
let segment=0,previous=null;
const replay=frames.map((f,i)=>{
 const dt=previous?(f.timestampMs-previous.timestampMs)/1000:null;
 const gap=dt!==null&&dt>.1;
 if(gap)segment++;
 const velocity=previous&&!gap?delta(f.positionM,previous.positionM).map(x=>x/dt):null;
 const q=f.orientationXyzw;
 const angle=previous&&!gap?2*Math.acos(Math.min(1,Math.abs(q.reduce((s,x,k)=>s+x*previous.orientationXyzw[k],0)/(norm(q)*norm(previous.orientationXyzw))))):null;
 const out={sourceFrame:d.startIndex+i,tMs:f.timestampMs-frames[0].timestampMs,positionM:delta(f.positionM,origin),orientationXyzw:q,velocityMps:velocity,angularSpeedRadps:angle===null?null:angle/dt,segment,quality:gap?'GAP_BOUNDARY':'POSE_REPORTED',evidenceClass:'DERIVED',absoluteUncertaintyM:null};
 previous=f;return out;
});
const gaps=replay.filter(x=>x.quality==='GAP_BOUNDARY').length;
const output={schema:'waveradar.spatial-replay.v1',sourceSha256:sha256,sourceId:d.id,frame:'WEBXR_LOCAL_TRANSLATED',units:'m',audit,quality:{gapThresholdMs:100,gaps,segments:segment+1,referenceIndependenceVerified:false},replay,requestedEvidence:['independent synchronized trajectory reference','calibrated reference uncertainty','separate sensor observations and dependency metadata'],decision:'HOLD',operationalPromotion:false,limitations:['100 ms gap threshold provisional','Finite difference velocity is not independently validated','Single derived WebXR modality; no cross-modal fusion or calibrated uncertainty','Replay contract only; no WIS renderer integration']};
console.log(JSON.stringify(output,null,2));
