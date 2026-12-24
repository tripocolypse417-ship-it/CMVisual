import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function project(input){
 const d=input.result;
 if(input.decision!=='HOLD'||d?.schema!=='waveradar.evidence-engine.v22'||d.operationalPromotion!==false||!Array.isArray(d.ledger)||!d.ledger.length||d.ledger.length>100000)throw Error('CONTRACT');
 let head='0'.repeat(64),last=-1;const ids=new Set();
 const events=d.ledger.map(e=>{
 const {hash:digest,...record}=e;
 if(!/^[a-f0-9]{64}$/.test(e.id)||ids.has(e.id)||e.previousHash!==head||hash(record)!==digest||!Number.isFinite(e.tMs)||e.tMs<=last||!Array.isArray(e.positionM)||e.positionM.length!==3||!e.positionM.every(Number.isFinite)||e.evidenceClass!=='DERIVED'||e.integrity!=='UNVERIFIED'||e.trackingGap!==(last>=0&&e.tMs-last>100))throw Error('LEDGER');
 ids.add(e.id);head=digest;last=e.tMs;
 return {id:e.id,tMs:e.tMs,positionM:e.positionM,trackingGap:e.trackingGap,evidenceClass:'DERIVED',integrity:'UNVERIFIED',absoluteUncertaintyM:null};
 });
 if(head!==d.head)throw Error('HEAD');
 return {schema:'waveradar.shared-projections.v24',head,events,views:{wis:{mode:'RESEARCH_REPLAY',eventIds:events.map(e=>e.id)},guardianX:{mode:'OFFLINE_REVIEW',navigationEnabled:false},lab:{mode:'REVIEW',chainConsistent:true,independentlyValidated:false}},layers:{spatial:'AVAILABLE_UNVERIFIED',thermal:'UNAVAILABLE',acoustic:'UNAVAILABLE',rf:'UNAVAILABLE',inertial:'UNAVAILABLE'},decision:'HOLD',operationalPromotion:false};
}
const input=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));const result=project(input);
const tests=[];for(const [name,mutate] of [['tamper',x=>x.result.ledger[0].positionM[0]+=1],['head',x=>x.result.head='bad'],['promotion',x=>x.result.operationalPromotion=true],['duplicate',x=>x.result.ledger.push(x.result.ledger[0])],['truncation',x=>x.result.ledger.pop()]]){const x=structuredClone(input);mutate(x);assert.throws(()=>project(x));tests.push({name,passed:true});}
console.log(JSON.stringify({result,tests,limitations:['Local consistency only, no authenticated checkpoint','Projection contract only, no live clients or sensor fusion'],decision:'HOLD'},null,2));