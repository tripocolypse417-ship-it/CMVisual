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
