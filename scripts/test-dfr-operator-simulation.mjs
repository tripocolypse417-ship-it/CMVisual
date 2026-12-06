import assert from 'node:assert/strict';
import { proposeDfrOperatorAction, assessDfrReconnaissance } from '../src/lib/dfrOperatorSimulation.js';
const session={mode:'SIMULATION',incidentId:'test',operatorId:'op',assetIds:['a','g']};
const asset={mode:'SIMULATION',incidentId:'test',assetId:'a',kind:'AERIAL',state:'IDLE',
  revision:0,linkStatus:'AVAILABLE',environmentStatus:'SIMULATED_TEST_SCENE',readiness:'READY'};
const action={id:'one',kind:'REQUEST_INSPECTION',operatorConfirmed:true,expectedRevision:0};
const run=(a=asset,x=action,s=session)=>proposeDfrOperatorAction({session:s,asset:a,action:x});
assert.equal(run().nextState,'INSPECTING');
assert.equal(run().liveDispatch,false);
assert.equal(run().evidenceClass,'SIMULATED');
assert.equal(run({...asset,kind:'GROUND',assetId:'g'}).ok,true);
assert.equal(run({...asset,mode:'LIVE'}).ok,false);
assert.equal(run(asset,action,{...session,mode:'LIVE'}).ok,false);
assert.equal(run({...asset,assetId:'other'}).ok,false);
assert.equal(run({...asset,incidentId:'other'}).ok,false);
assert.equal(run({...asset,revision:1}).reason,'STALE_STATE');
assert.equal(run({...asset,linkStatus:'UNKNOWN'}).ok,false);
assert.equal(run({...asset,readiness:'UNKNOWN'}).ok,false);
assert.equal(run(asset,{...action,operatorConfirmed:false}).ok,false);
assert.equal(run(asset,{...action,kind:'ARM'}).ok,false);
assert.equal(run(asset,{...action,kind:'ABORT'}).nextState,'ABORTED');
assert.equal(run({...asset,state:'ABORTED'}).ok,false);
assert.equal(run(asset,{...action,kind:'HOLD'}).nextState,'HOLDING');
assert.equal(run(asset,{...action,kind:'REQUEST_RETURN'}).nextState,'RETURN_REQUESTED');
for(const coverage of ['COMPLETE_AS_REPORTED','UNKNOWN',undefined]){
 const r=assessDfrReconnaissance({robotFeasibility:'AVAILABLE',coverage,urgentHumanNeed:true});
 assert.equal(r.sceneClearance,false);
 assert.equal(r.humanEntryAuthorization,false);
 assert.equal(r.automaticDispatch,false);
 assert.equal(r.escalation,'URGENT_INCIDENT_COMMAND_REVIEW');
}
console.log('DFR simulated operator and advisory gates passed');
