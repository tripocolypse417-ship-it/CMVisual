/**
 * Local Ollama adapter. Transport is injected; only loopback HTTP is accepted.
 * This does not assert browser/WebView/hosted-server reachability.
 */
const DEFAULT_TIMEOUT_MS=30000, MAX_OUTPUT_TOKENS=2048, MAX_PROMPT_CHARS=32000, MAX_RESPONSE_BYTES=2*1024*1024;
const LOOPBACK=new Set(['localhost','127.0.0.1','[::1]']);
function configOf(c){
 if(!c||typeof c!=='object')throw new TypeError('OLLAMA_CONFIG_REQUIRED');
 if(typeof c.modelId!=='string'||!c.modelId.trim())throw new TypeError('OLLAMA_MODEL_ID_REQUIRED');
 if(typeof c.expectedDigest!=='string'||!/^[a-f0-9]{64}$/i.test(c.expectedDigest))throw new TypeError('OLLAMA_EXPECTED_DIGEST_REQUIRED');
 const u=new URL(c.baseUrl||'http://127.0.0.1:11434');
 if(u.protocol!=='http:'||!LOOPBACK.has(u.hostname)||u.username||u.password||u.search||u.hash)throw new TypeError('OLLAMA_ENDPOINT_MUST_BE_LOOPBACK_HTTP');
 u.pathname=u.pathname.replace(/\/$/,'');
 return {baseUrl:u.toString().replace(/\/$/,''),modelId:c.modelId.trim(),expectedDigest:c.expectedDigest.toLowerCase()};
}
async function boundedJson(res){
 const declared=Number(res.headers?.get?.('content-length'));
 if(Number.isFinite(declared)&&declared>MAX_RESPONSE_BYTES)throw new Error('OLLAMA_RESPONSE_TOO_LARGE');
 let raw;
 if(res.body&&typeof res.body.getReader==='function'){
  const reader=res.body.getReader(),chunks=[];let total=0;
  try{
   while(true){
    const {done,value}=await reader.read();
    if(done)break;
    total+=value.byteLength;
    if(total>MAX_RESPONSE_BYTES){await reader.cancel();throw new Error('OLLAMA_RESPONSE_TOO_LARGE');}
    chunks.push(value);
   }
  }catch(error){try{await reader.cancel();}catch{}throw error;}
  const bytes=new Uint8Array(total);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 }else if(typeof res.text==='function'){
  raw=await res.text();
  if(new TextEncoder().encode(raw).byteLength>MAX_RESPONSE_BYTES)throw new Error('OLLAMA_RESPONSE_TOO_LARGE');
 }else{
  // Lightweight injected test transports may expose only json(); real Fetch responses use a bounded body reader.
  const data=await res.json();
  if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('OLLAMA_RESPONSE_INVALID');
  return data;
 }
 let data;
 try{data=JSON.parse(raw);}catch{throw new Error('OLLAMA_RESPONSE_INVALID_JSON');}
 if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('OLLAMA_RESPONSE_INVALID');
 return data;
}
async function jsonRequest(fetchImpl,url,init,timeoutMs,parentSignal){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),timeoutMs);
 const abort=()=>ctl.abort();
 if(parentSignal){if(parentSignal.aborted)abort();else parentSignal.addEventListener('abort',abort,{once:true});}
 try{
  const res=await fetchImpl(url,{...init,redirect:'error',signal:ctl.signal});
  if(!res||res.ok!==true)throw new Error('OLLAMA_HTTP_ERROR');
  return await boundedJson(res);
 }catch(e){if(ctl.signal.aborted)throw new Error(parentSignal?.aborted?'OLLAMA_REQUEST_ABORTED':'OLLAMA_REQUEST_TIMEOUT');throw e;}
 finally{clearTimeout(timer);if(parentSignal)parentSignal.removeEventListener('abort',abort);}
}
function promptOf(messages){
 if(!Array.isArray(messages)||!messages.length)throw new TypeError('OLLAMA_MESSAGES_REQUIRED');
 const prompt=messages.map(m=>{
  if(!m||!['system','user','assistant'].includes(m.role)||typeof m.content!=='string'||!m.content.trim())throw new TypeError('OLLAMA_MESSAGE_INVALID');
  return m.role.toUpperCase()+': '+m.content.trim();
 }).join('\n\n');
 if(prompt.length>MAX_PROMPT_CHARS)throw new RangeError('OLLAMA_PROMPT_TOO_LARGE');
 return prompt;
}
export function createLocalOllamaAdapter(config,deps={}){
 const c=configOf(config),fetchImpl=deps.fetchImpl||globalThis.fetch;
 if(typeof fetchImpl!=='function')throw new TypeError('OLLAMA_FETCH_REQUIRED');
 const timeout=Number.isInteger(config.timeoutMs)?Math.min(Math.max(config.timeoutMs,1000),120000):DEFAULT_TIMEOUT_MS;
 async function inspect(signal){
  const tags=await jsonRequest(fetchImpl,c.baseUrl+'/api/tags',{method:'GET'},timeout,signal);
  if(!Array.isArray(tags.models))throw new Error('OLLAMA_MODEL_LIST_INVALID');
  const model=tags.models.find(m=>m&&(m.name===c.modelId||m.model===c.modelId));
  if(!model||typeof model.digest!=='string'||!/^[a-f0-9]{64}$/i.test(model.digest))throw new Error('OLLAMA_MODEL_OR_DIGEST_NOT_FOUND');
  const digest=model.digest.toLowerCase();
  if(digest!==c.expectedDigest)throw new Error('MODEL_DIGEST_MISMATCH:REQUIRE_REQUALIFICATION');
  return digest;
 }
 return Object.freeze({
  providerId:'ollama',adapterVersion:'ollama-local-v1',
  capabilities:Object.freeze(['reasoning','coding','structured_output']),
  async healthCheck({signal}={}){const modelDigest=await inspect(signal);return Object.freeze({status:'healthy',modelId:c.modelId,modelDigest});},
  async invoke(request,{signal}={}){
   const digest=await inspect(signal),tokens=Number.isInteger(request.maxOutputTokens)?Math.min(Math.max(request.maxOutputTokens,1),MAX_OUTPUT_TOKENS):512;
   const body=await jsonRequest(fetchImpl,c.baseUrl+'/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:c.modelId,prompt:promptOf(request.messages),stream:false,options:{num_predict:tokens}})},timeout,signal);
   if(body.done!==true||typeof body.response!=='string'||!body.response.trim())throw new Error('OLLAMA_GENERATION_RESPONSE_INVALID');
   return {modelId:c.modelId,modelVersion:digest,output:body.response.trim(),finishReason:body.done_reason||'unknown',usage:{promptTokens:Number.isInteger(body.prompt_eval_count)?body.prompt_eval_count:null,outputTokens:Number.isInteger(body.eval_count)?body.eval_count:null,totalDurationNs:Number.isFinite(body.total_duration)?body.total_duration:null}};
  }
 });
}
