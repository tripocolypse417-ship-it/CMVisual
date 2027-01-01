import assert from 'node:assert/strict';
import {createLocalOllamaAdapter} from '../src/lib/localOllamaProvider.js';
import {invokeProviderAdapter,UNIVERSAL_MIND_ADAPTER_PROTOCOL} from '../src/lib/universalMindAdapterContract.js';
const digest='a8b0c51577010a279d933d14c2a8ab4b268079d44c5c8830c0a93900f1827c67',modelId='qwen2.5:0.5b';
const request={protocol:UNIVERSAL_MIND_ADAPTER_PROTOCOL,requestId:'local-1',taskId:'smoke',objective:'Local non-operational smoke test',messages:[{role:'user',content:'Reply READY.'}],requiredCapabilities:['reasoning'],sensitivity:'public',maxOutputTokens:32};
function fakeFetch({currentDigest=digest,generated='READY.',done=true,fail=false,rawResponse=null,contentLength=null}={}){
 const calls=[];
 const response=(value)=>({ok:true,headers:{get:(name)=>name==='content-length'&&contentLength!=null?String(contentLength):null},text:async()=>rawResponse??JSON.stringify(value)});
 const fetchImpl=async(url,init={})=>{calls.push({url,init});assert.equal(init.redirect,'error');if(url.endsWith('/api/tags'))return response({models:[{name:modelId,digest:currentDigest}]});if(url.endsWith('/api/generate')){if(fail)return{ok:false};const b=JSON.parse(init.body);assert.equal(b.stream,false);assert.equal(b.model,modelId);assert.equal(b.options.num_predict,32);return response({done,response:generated,done_reason:'stop',prompt_eval_count:7,eval_count:2});}throw Error('UNEXPECTED_URL');};
 return{fetchImpl,calls};
}
const fake=fakeFetch(),adapter=createLocalOllamaAdapter({modelId,expectedDigest:digest},{fetchImpl:fake.fetchImpl});
assert.equal((await adapter.healthCheck()).status,'healthy');
const result=await invokeProviderAdapter(adapter,request,{authorized:true});
assert.equal(result.providerId,'ollama');assert.equal(result.modelVersion,digest);assert.equal(result.output,'READY.');
assert.equal(result.evidenceClass,'PROPOSED');assert.equal(result.requiresVerification,true);
assert.ok(fake.calls.some(c=>c.url.endsWith('/api/tags')));assert.ok(fake.calls.some(c=>c.url.endsWith('/api/generate')));
const changed=createLocalOllamaAdapter({modelId,expectedDigest:digest},{fetchImpl:fakeFetch({currentDigest:'b'.repeat(64)}).fetchImpl});
await assert.rejects(()=>changed.healthCheck(),/MODEL_DIGEST_MISMATCH:REQUIRE_REQUALIFICATION/);
await assert.rejects(()=>invokeProviderAdapter(adapter,request),/OWNER_POLICY_GATE_REQUIRED/);
assert.throws(()=>createLocalOllamaAdapter({modelId,expectedDigest:digest,baseUrl:'http://example.com:11434'},{fetchImpl:fake.fetchImpl}),/OLLAMA_ENDPOINT_MUST_BE_LOOPBACK_HTTP/);
const malformed=createLocalOllamaAdapter({modelId,expectedDigest:digest},{fetchImpl:fakeFetch({generated:''}).fetchImpl});
await assert.rejects(()=>malformed.invoke(request),/OLLAMA_GENERATION_RESPONSE_INVALID/);
await assert.rejects(()=>adapter.invoke({...request,messages:[{role:'user',content:'x'.repeat(32001)}]}),/OLLAMA_PROMPT_TOO_LARGE/);
const failed=createLocalOllamaAdapter({modelId,expectedDigest:digest},{fetchImpl:fakeFetch({fail:true}).fetchImpl});
await assert.rejects(()=>failed.invoke(request),/OLLAMA_HTTP_ERROR/);
console.log('Universal Mind local Ollama adapter tests: PASS');
