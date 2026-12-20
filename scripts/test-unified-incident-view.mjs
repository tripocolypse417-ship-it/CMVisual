import assert from 'node:assert/strict';
import {buildUnifiedIncidentView} from '../src/lib/unifiedIncidentView.js';
const now=1800000000000;
const input={incidentId:'A',observations:[
 {incidentId:'A',eventId:'z',observedAt:now-1,evidenceClass:'measured',sourceId:'cam',integrityStatus:'verified',independentValidation:'verified',position:[1,2,3]},
 {incidentId:'B',eventId:'other',observedAt:now-3,evidenceClass:'measured'},
 {incidentId:'A',eventId:'a',observedAt:now-2,evidenceClass:'simulated'},
 {incidentId:'A',eventId:'z',observedAt:now-1,evidenceClass:'measured'}]};
const result=buildUnifiedIncidentView(input,now);
assert.deepEqual(result.replay.map(x=>x.eventId),['a','z']);
assert.equal(result.replay[1].integrity,'UNVERIFIED');
assert.equal(result.replay[1].position,undefined);
assert.equal(result.operationalTargetLock,false);
assert.equal(result.immutableLedgerConnected,false);
assert.equal(result.views.wis,result.views.android);
assert.equal(buildUnifiedIncidentView({incidentId:'A',observations:null},now).status,'INVALID_INPUT');
console.log('Unified incident read model tests passed');
