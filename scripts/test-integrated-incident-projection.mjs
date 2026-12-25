import assert from 'node:assert/strict';
import { projectIncident } from '../src/lib/integratedIncidentProjection.js';
const now='2026-12-17T20:01:00Z';
const mk=(id,channel,evidenceClass='simulated',timestamp='2026-12-17T20:00:59Z')=>({
 id,incidentId:'training-1',source:'controlled-exercise',evidenceClass,timestamp,
 ...(evidenceClass==='simulated'?{}:{calibrationVersion:'lab-v1'}),
 payload:{channel,data:{candidate:'synthetic'}}});
const events=[mk('w','worldModel'),mk('a','activeSensing'),mk('d','coordination'),mk('h','hud'),mk('old','hud','measured','2026-12-17T19:59:00Z'),mk('foreign','hud')];
events[5].incidentId='other';
const p=projectIncident(events,'training-1',now);
assert.deepEqual(Object.fromEntries(Object.entries(p.layers).map(([k,v])=>[k,v.length])),{worldModel:1,activeSensing:1,coordination:1,hud:2});
assert.equal(p.layers.hud[0].stale,true);
assert.equal(p.layers.hud[0].independentlyVerified,false);
assert.equal(p.operationallyApproved,false);
assert.equal(p.independentlyValidated,false);
assert.equal(p.layers.worldModel[0].evidenceClass,'simulated');
assert.deepEqual(projectIncident([...events].reverse(),'training-1',now),p);
assert.throws(()=>projectIncident([...events,mk('w','hud')],'training-1',now),/duplicate/);
assert.throws(()=>projectIncident([mk('bad','hud','measured')].map(x=>({...x,calibrationVersion:null})),'training-1',now),/Calibration/);
console.log('integrated incident projection gates passed');

const spatial = {...mk('spatial','worldModel'),coordinateFrame:'local',payload:{channel:'worldModel',data:{position:[1,2,3],units:'m'}}};
const scene = projectIncident([spatial],'training-1',now,{sceneOptions:{frame:'local',simulation:true}}).spatialScene;
assert.deepEqual(scene.geometry[0].position,[1,2,3]);
assert.equal(scene.operationallyApproved,false);
assert.equal(projectIncident([spatial],'training-1',now,{sceneOptions:{frame:'other',simulation:true}}).spatialScene.unavailable[0].reason,'FRAME_MISMATCH');
assert.equal(projectIncident([spatial],'training-1',now,{sceneOptions:{frame:'local'}}).spatialScene.unavailable[0].reason,'MODE_MISMATCH');
const notice={id:'n1',kind:'notice',incidentId:'training-1',authorized:true,evidenceClass:'measured',knownAt:Date.parse(now)-1000,expiresAt:Date.parse(now)+1000,priority:'critical',recipients:['chief']};
assert.equal(projectIncident([],'training-1',now,{recipientId:'chief',noticeEvents:[notice]}).cooperativeNotices[0].state,'ACK_UNKNOWN');
console.log('shared spatial and cooperative projection gates passed');
