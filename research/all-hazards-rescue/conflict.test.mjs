import assert from 'node:assert/strict';
import {projectConsumers} from './consumer-projections.mjs';
const d={id:'d',incidentId:'i',victimId:'v',type:'DISCOVER',sequence:0,clockDomain:'test',receivedAtMs:10};
const policy={incidentId:'i',knowledgeAtMs:30,maxAgeMs:20,clockDomain:'test'};
const bad={...d,id:'bad',type:'UNKNOWN',sequence:1,receivedAtMs:20};
const views=projectConsumers([d,bad],policy);
for(const v of Object.values(views)){
 assert.equal(v.integrityStatus,'BLOCKED_EVENT_CONFLICT');
 assert.equal(v.view.unresolved,null);
 assert.equal(v.view.incidentClearance,'NOT_ESTABLISHED');
 assert.equal(v.operationallyValidated,false);
}
assert.equal(projectConsumers([d,bad],{...policy,knowledgeAtMs:15}).wis.view.unresolved,1);
