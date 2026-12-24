import assert from 'node:assert/strict';
import {buildSiteSnapshot} from '../src/lib/fusion/omniWorld.mjs';
const records=Array.from({length:11},(_,i)=>({siteId:'fixture',authorized:true,calibrated:true,evidenceClass:'MEASURED',timestamp:i+1,value:i===10?100:20+i%3,source:'fixture',metric:'temperature',unit:'C',evidenceId:String(i)}));
const s=buildSiteSnapshot(records,{siteId:'fixture',baselineEnd:11,asOf:12});
assert.equal(s.changes.results[0].status,'ANOMALY_CANDIDATE');
assert.equal(s.cause,'UNDETERMINED');
assert.equal(s.route.status,'UNAVAILABLE');
assert.equal(s.geometry.status,'UNKNOWN');
assert.equal(buildSiteSnapshot([],{siteId:'fixture',baselineEnd:11,asOf:12}).changes.status,'INSUFFICIENT_EVIDENCE');
console.log('Synthetic world snapshot contracts passed');

import {buildIncidentTimeline} from '../src/lib/fusion/omniHistory.mjs';
import {screenChanges} from '../src/lib/fusion/omniWatch.mjs';
for(const asOf of [undefined,null,NaN,Infinity,'12']){
 const opts={siteId:'fixture',baselineEnd:11,incidentAt:11,asOf};
 assert.equal(buildSiteSnapshot(records,opts).status,'UNAVAILABLE');
 assert.equal(buildIncidentTimeline(records,opts).status,'UNAVAILABLE');
 assert.equal(screenChanges(records,opts).status,'UNAVAILABLE');
}
assert.equal(buildSiteSnapshot(records,{siteId:'fixture',baselineEnd:12,asOf:12}).status,'UNAVAILABLE');

// A historical view must not admit observations received after its cutoff.
const delayed=records.map(r=>({...r,receivedAt:r.timestamp}));
delayed[10]={...delayed[10],receivedAt:13};
const historical=buildSiteSnapshot(delayed,{siteId:'fixture',baselineEnd:11,asOf:12});
assert.equal(historical.status,'RESEARCH_SNAPSHOT');
assert.equal(historical.changes.status,'INSUFFICIENT_EVIDENCE');
assert.equal(historical.timeline.incident.length,0);
const invalidReceipt=records.map(r=>({...r,receivedAt:r.timestamp}));
invalidReceipt[10]={...invalidReceipt[10],receivedAt:'invalid'};
assert.equal(buildSiteSnapshot(invalidReceipt,{siteId:'fixture',baselineEnd:11,asOf:12}).timeline.incident.length,0);

// Strict historical qualification rejects missing receipt times without breaking legacy research views.
const strictMissing=buildSiteSnapshot(records,{siteId:'fixture',baselineEnd:11,asOf:12,requireReceiptTime:true});
assert.equal(strictMissing.timeline.incident.length,0);
assert.equal(strictMissing.changes.status,'INSUFFICIENT_EVIDENCE');
const strictComplete=buildSiteSnapshot(records.map(r=>({...r,receivedAt:r.timestamp})),{siteId:'fixture',baselineEnd:11,asOf:12,requireReceiptTime:true});
assert.equal(strictComplete.timeline.incident.length,1);
assert.equal(strictComplete.changes.results[0].status,'ANOMALY_CANDIDATE');
