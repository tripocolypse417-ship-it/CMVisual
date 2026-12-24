import fs from 'node:fs';
import crypto from 'node:crypto';
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const vec=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);
function audit(d){
 const hold=reason=>({state:'HOLD',reason,operationalPromotion:false});
 if(d?.schema!=='waveradar.browser-pose-diagnostic.v1'||d.source!=='WEBXR_IMMERSIVE_AR'||d.referenceSpace!=='local'||d.timestampDomain!=='WEBXR_ANIMATION_FRAME_MS')return hold('UNSUPPORTED_SCHEMA');
 const {frames:f,startIndex:a,finishIndex:b}=d;
 if(!Array.isArray(f)||!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<=a||b>=f.length||!Number.isFinite(d.referenceM)||d.referenceM<=0)return hold('INVALID_INPUT');
 if(f.some((s,i)=>!Number.isFinite(s?.timestampMs)||(i&&s.timestampMs<=f[i-1].timestampMs)))return hold('CLOCK_ORDER');
 const valid=s=>s?.state==='POSITION_REPORTED'&&vec(s.positionM,3)&&vec(s.orientationXyzw,4)&&Math.abs(Math.hypot(...s.orientationXyzw)-1)<.01;
 const movement=f.slice(a,b+1);
 if(!movement.every(valid))return hold('MOVEMENT_POSE_GAP');
 function endpoint(e,index){
 if(!e||!Number.isInteger(e.firstIndex)||e.firstIndex<0||e.lastIndex!==index||e.firstIndex>index)return null;
 const w=f.slice(e.firstIndex,index+1);
 if(w.length<2||!w.every(valid))return null;
 const mean=[0,1,2].map(k=>w.reduce((s,x)=>s+x.positionM[k],0)/w.length);
 return {mean,count:w.length,spreadM:Math.max(...w.map(x=>dist(x.positionM,mean))),durationMs:w.at(-1).timestampMs-w[0].timestampMs};
 }
 const start=endpoint(d.endpointScreening?.start,a),finish=endpoint(d.endpointScreening?.finish,b);
 if(!start||!finish)return hold('ENDPOINT_WINDOW_INVALID');
 const displacementM=dist(start.mean,finish.mean),errorM=Math.abs(displacementM-d.referenceM);
 const gaps=movement.slice(1).map((s,i)=>s.timestampMs-movement[i].timestampMs);
 const maxGapMs=Math.max(...gaps);
 return {state:'CONDITIONAL_REVIEW',evidenceClass:'DERIVED',integrity:'UNVERIFIED',referenceClass:'OPERATOR_REPORTED',referenceM:d.referenceM,displacementM,errorM,relativeError:errorM/d.referenceM,endpointTargetMet:errorM<=.1,frames:f.length,validFrames:f.filter(valid).length,movementFrames:movement.length,maxGapMs,durationMs:movement.at(-1).timestampMs-movement[0].timestampMs,start,finish,trajectoryAccuracy:null,independentlyValidated:false,operationalPromotion:false,decision:'HOLD'};
}
if(!process.argv[2])throw Error('Provide WebXR JSON export path');
const raw=fs.readFileSync(process.argv[2]);
let result;try{result=audit(JSON.parse(raw))}catch{result={state:'HOLD',reason:'PARSE_OR_EVALUATION_FAILURE'}}
console.log(JSON.stringify({sha256:crypto.createHash('sha256').update(raw).digest('hex'),...result,limitations:['Endpoint reference only; no synchronized ground truth','Endpoint windows supplied by capture; spread is not accuracy','No authenticated calibration or independent reference','No live WIS integration or operational promotion']},null,2));
