import assert from "node:assert/strict";
import { createUniversalMindService } from "../src/service.mjs";
import { createMemoryRepository } from "../src/memory-repository.mjs";
const OWNER="owner:stable-principal", OTHER="collaborator:other";
const repository=createMemoryRepository();
const service=createUniversalMindService({
 ownerPrincipalId:OWNER, repository, clock:()=> "2026-12-31T12:00:00.000Z",
 authenticate:async req=>{
  const token=req.headers.get("authorization");
  if(token==="Bearer owner-test-token") return {authenticated:true,principalId:OWNER};
  if(token==="Bearer other-test-token") return {authenticated:true,principalId:OTHER};
  return null;
 }
});
const call=(path,{method="GET",token,body}={})=>service.handle(new Request("http://localhost"+path,{
 method,headers:{...(token?{authorization:token}:{}),...(body?{"content-type":"application/json"}:{})},
 body:body?JSON.stringify(body):undefined
}));
const owner="Bearer owner-test-token", other="Bearer other-test-token";
assert.equal((await call("/health")).status,200);
assert.equal((await call("/v1/memories")).status,401);
assert.equal((await call("/v1/memories",{token:other})).status,403);
assert.equal((await call("/v1/memories",{method:"DELETE",token:owner})).status,405);
const memory={memoryId:"memory_0001",title:"Architecture decision",content:"Keep core portable.",kind:"decision"};
const created=await call("/v1/memories",{method:"POST",token:owner,body:{item:memory}});
assert.equal(created.status,201);
const saved=await created.json();
assert.equal(saved.item.ownerId,OWNER);
assert.equal(saved.item.egressPolicy,"LOCAL_ONLY");
assert.equal((await call("/v1/memories",{token:owner})).status,200);
assert.equal((await call("/v1/memories",{token:other})).status,403);
assert.equal((await call("/v1/memories",{method:"POST",token:owner,body:{item:memory}})).status,409);
const task={taskId:"task_000001",title:"Portability tests",objective:"Prove export and restore.",acceptanceCriteria:["Test owner isolation"]};
const taskResponse=await call("/v1/tasks",{method:"POST",token:owner,body:{item:task}});
assert.equal(taskResponse.status,201);
assert.equal((await taskResponse.json()).item.operationalEligible,false);
assert.equal((await call("/v1/tasks",{method:"POST",token:owner,body:{item:{...task,taskId:"task_000002",operationalEligible:true}}})).status,400);
const event={eventId:"event_00001",type:"decision.recorded",summary:"Portable service contract test"};
assert.equal((await call("/v1/events",{method:"POST",token:owner,body:{item:event}})).status,201);
assert.equal((await call("/v1/events",{method:"POST",token:owner,body:{item:{...event,eventId:"bad"}}})).status,400);
const oversized=new Request("http://localhost/v1/memories",{method:"POST",headers:{authorization:owner},body:JSON.stringify({item:{...memory,memoryId:"memory_0002",content:"x".repeat(24001)}})});
assert.equal((await service.handle(oversized)).status,413);
assert.throws(()=>createUniversalMindService({ownerPrincipalId:OWNER,repository}),/AUTHENTICATION_ADAPTER_REQUIRED/);
assert.throws(()=>createUniversalMindService({ownerPrincipalId:OWNER,authenticate:async()=>null}),/PERSISTENCE_ADAPTER_INCOMPLETE/);
console.log("Universal Mind portable service tests: PASS");
