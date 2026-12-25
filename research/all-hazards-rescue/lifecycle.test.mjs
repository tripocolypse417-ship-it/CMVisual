import assert from 'node:assert/strict';
import {projectRescue} from './lifecycle.mjs';
const event=(type,sequence,extra={})=>({id:'e'+sequence,incidentId:'incident',victimId:'victim',type,sequence,...extra});
const d=event('DISCOVER',0), l=event('TRACK_LOST',1);
const r=event('RECOVERED',2,{confirmation:'HUMAN_ATTESTED',evidenceRef:'recovery'});
const h=event('SAFE_HANDOFF',3,{confirmation:'HUMAN_ATTESTED',evidenceRef:'handoff'});
assert.equal(projectRescue([d,l])[0].stage,'UNRESOLVED');
assert.equal(projectRescue([d,l])[0].tracking,'LAST_KNOWN_OR_UNKNOWN');
assert.equal(projectRescue([d,d,l]).length,1);
assert.throws(()=>projectRescue([d,{...d,type:'TRACK_LOST'}]),/EVENT_COLLISION/);
assert.throws(()=>projectRescue([d,h]),/HANDOFF_UNCONFIRMED/);
assert.throws(()=>projectRescue([d,event('RECOVERED',1)]),/RECOVERY_UNCONFIRMED/);
assert.equal(projectRescue([d,l,r,h])[0].stage,'SAFE_HANDOFF');
assert.throws(()=>projectRescue([d,l,event('TRACK_LOST',0,{id:'late'})]),/OUT_OF_ORDER/);


const p={xyz:[1,2,3],units:'m',frame:'incident-local',uncertaintyM:2,observedAtMs:100,evidenceClass:'MEASURED'};
const o=event('OBSERVE_POSITION',1,{position:p,evidenceRef:'synthetic-fixture'});
const lost=event('TRACK_LOST',2);
const reacquired=event('OBSERVE_POSITION',3,{position:{...p,observedAtMs:200,xyz:[2,3,4]},evidenceRef:'synthetic-fixture-2'});
assert.deepEqual(projectRescue([d,o,lost])[0].lastPosition.xyz,[1,2,3]);
assert.equal(projectRescue([d,o,lost])[0].stage,'UNRESOLVED');
assert.deepEqual(projectRescue([d,o,lost,reacquired])[0].lastPosition.xyz,[2,3,4]);
assert.throws(()=>projectRescue([d,{...o,position:{...p,evidenceClass:'SIMULATED'}}]),/INVALID_POSITION/);
assert.throws(()=>projectRescue([d,o,{...reacquired,position:{...p,frame:'other'}}]),/POSITION_FRAME_OR_TIME_CONFLICT/);
assert.throws(()=>projectRescue([d,o,{...reacquired,position:p}]),/POSITION_FRAME_OR_TIME_CONFLICT/);
assert.throws(()=>projectRescue([d,{...o,position:{...p,uncertaintyM:0}}]),/INVALID_POSITION/);
console.log('15 synthetic assertions passed');
