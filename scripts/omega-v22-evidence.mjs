import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
const hash=x=>createHash('sha256').update(x).digest('hex');
export function ingest(d){
 if(d.schema!=='waveradar.shared-evidence.v1'||d.units!=='m'||d.frame!=='WEBXR_LOCAL_TRANSLATED'||d.decision!=='HOLD'||d.operationalPromotion!==false||!Array.isArray(d.events)||!d.events.length||d.events.length>100000)throw Error('CONTRACT');
 const ids=new Set();let head='0'.repeat(64),last=-1;
 const ledger=d.events.map(e=>{
 if(!/^[a-f0-9]{64}$/.test(e.id)||ids.has(e.id)||!Number.isFinite(e.tMs)||e.tMs<=last||!Array.isArray(e.positionM)||e.positionM.length!==3||!e.positionM.every(Number.isFinite)||e.evidenceClass!=='DERIVED'||e.integrity!=='UNVERIFIED'||e.operationalPromotion!==false||e.absoluteUncertaintyM!==null)throw Error('EVENT');
 const gap=last>=0&&e.tMs-last>100;last=e.tMs;ids.add(e.id);
 const record={id:e.id,tMs:e.tMs,positionM:e.positionM,trackingGap:gap,evidenceClass:'DERIVED',integrity:'UNVERIFIED',previousHash:head};head=hash(JSON.stringify(record));return {...record,hash:head};
 });
 return {schema:'waveradar.evidence-engine.v22',ledger,head,layers:{spatial:{state:'AVAILABLE_UNVERIFIED',count:ledger.length},thermal:{state:'UNAVAILABLE'},acoustic:{state:'UNAVAILABLE'},rf:{state:'UNAVAILABLE'},inertial:{state:'UNAVAILABLE'}},challenge:{state:'HOLD',reason:'NO_AUTHENTICATED_INDEPENDENT_MODALITIES'},operationalPromotion:false};
}
const event={id:'a'.repeat(64),tMs:0,positionM:[0,0,0],evidenceClass:'DERIVED',integrity:'UNVERIFIED',operationalPromotion:false,absoluteUncertaintyM:null};
const fixture={schema:'waveradar.shared-evidence.v1',units:'m',frame:'WEBXR_LOCAL_TRANSLATED',decision:'HOLD',operationalPromotion:false,events:[event]};
assert.equal(ingest(fixture).ledger.length,1);
for(const patch of [{operationalPromotion:true},{integrity:'VERIFIED'},{positionM:[null,0,0]}])assert.throws(()=>ingest({...fixture,events:[{...event,...patch}]}));
assert.throws(()=>ingest({...fixture,events:[event,event]}));
const result=process.argv[2]?ingest(JSON.parse(fs.readFileSync(process.argv[2],'utf8'))):null;
console.log(JSON.stringify({syntheticChecksPassed:5,result,limitations:['Local hash chain is not authenticated','No clock synchronization or multimodal fusion implemented','No live UI integration'],decision:'HOLD'},null,2));
