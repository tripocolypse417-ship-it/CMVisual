import {projectPrearrivalFixture} from '../src/lib/fusion/prearrivalFixture.js';
function runTests(project){
  let n=0;const check=(x,msg)=>{if(!x)throw Error(msg);n++;};
  const c={incidentId:"incident1",trackId:"track1",nowMs:10000};
  const r={incidentId:"incident1",trackId:"track1",observedAtMs:9000,sourceId:"fixture1",observationId:"obs1",field:"respiration",unit:"breaths/min",value:18,evidenceClass:"SIMULATED",clockDomain:"FIXTURE_CLOCK"};
  const p=records=>project({...c,records});
  check(p([r]).fields[0].readings.length===1,"fixture accepted");
  for(const changed of [{incidentId:"other"},{trackId:"other"},{evidenceClass:"MEASURED"},{observedAtMs:0},{observedAtMs:10001},{clockDomain:"other"},{unit:"Hz"},{value:NaN},{value:-1},{sourceId:""},{field:"violenceScore"},{field:"mentalIllness"},{field:"eeg"}])check(p([{...r,...changed}]).fields.every(f=>f.status==="UNAVAILABLE"),"invalid fixture rejected "+JSON.stringify(changed));
  check(p([r,r]).fields[0].readings.length===1,"idempotent duplicate");
  check(p([r,{...r,value:19}]).collisionCount===1&&p([r,{...r,value:19}]).fields[0].status==="UNAVAILABLE","collision quarantined");
  check(p([r,{...r,sourceId:"fixture2",value:19}]).fields[0].readings.length===2,"no averaging");
  check(!p([r]).operationalAuthorization&&!p([r]).clinicalAuthorization&&!p([r]).liveTransport,"no authorization");
  let rejected=false;try{project({...c,records:[],maxAgeMs:0})}catch{rejected=true}check(rejected,"bad context rejected");
  return n;
}
console.log(`Passed ${runTests(projectPrearrivalFixture)} synthetic contract checks`);
