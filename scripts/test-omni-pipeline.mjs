import assert from 'node:assert/strict';
import {buildResearchIncident,replayResearchIncident} from '../src/lib/fusion/omniPipeline.mjs';
const options={siteId:'A',asOf:20,baselineEnd:11};
const records=Array.from({length:12},(_,i)=>({siteId:'A',authorized:true,calibrated:true,evidenceClass:'MEASURED',timestamp:i+1,value:20+i%3,source:'fixture',metric:'temperature',unit:'C',evidenceId:String(i)}));
const result=await buildResearchIncident([...records,{...records[0],siteId:'B'}],options);
assert.equal(result.status,'RESEARCH_ONLY');
assert.equal(result.ledger.entries.length,12);
assert.equal(result.operationalReady,false);
assert.equal((await replayResearchIncident(result.ledger,result.ledger.head,options)).status,'RESEARCH_ONLY');
const mixed=await buildResearchIncident([
 ...records,
 {...records[0],evidenceId:'sim-1',evidenceClass:'SIMULATED',timestamp:15},
 {...records[0],evidenceId:'derived-1',evidenceClass:'DERIVED',timestamp:16},
 {...records[0],evidenceId:'offsite',siteId:'B',timestamp:17},
 {...records[0],evidenceId:'future',timestamp:21},
 {...records[0],evidenceId:'not-authorized',authorized:false,timestamp:19},
],options);
const {command,helmet}=mixed.views;
assert.equal(command.snapshotKey,helmet.snapshotKey);
assert.deepEqual(command.measuredIncidentRefs.map(r=>r.evidenceId),['10','11']);
assert.deepEqual(command.researchRefs.map(r=>[r.evidenceId,r.evidenceClass]),[['sim-1','SIMULATED'],['derived-1','DERIVED']]);
assert.equal(helmet.measuredIncidentCount,2);
assert.equal(helmet.researchRefs,undefined);
assert.equal(helmet.geometry.status,'UNKNOWN');
assert.equal(helmet.route.status,'UNAVAILABLE');
assert.equal(helmet.prediction.status,'UNAVAILABLE');
assert.equal(helmet.operationalReady,false);
assert.equal(command.operationalReady,false);
const replayed=await replayResearchIncident(mixed.ledger,mixed.ledger.head,options);
assert.deepEqual(replayed.views,mixed.views);
const earlier=await replayResearchIncident(mixed.ledger,mixed.ledger.head,{...options,asOf:12});
assert.notEqual(earlier.views.command.snapshotKey,command.snapshotKey);
assert.equal(earlier.views.command.researchRefs.length,0);
const tampered=structuredClone(result.ledger);tampered.entries[0].payload.value=999;
const rejected=await replayResearchIncident(tampered,result.ledger.head,options);
assert.equal(rejected.status,'INTEGRITY_FAILED');
assert.equal(rejected.views,undefined);
console.log('Synthetic incident pipeline contracts passed');

// Missing or invalid reconstruction time must fail closed, including replay.
for(const asOf of [undefined,NaN,Infinity,null,'20']){
 const invalid={...options,asOf};
 assert.equal((await buildResearchIncident(records,invalid)).status,'UNAVAILABLE');
 assert.equal((await replayResearchIncident(result.ledger,result.ledger.head,invalid)).status,'UNAVAILABLE');
}
