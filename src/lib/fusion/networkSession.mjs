import {createBrowserNetworkAdapter} from './browserNetwork.mjs';
export function startNetworkSession({onObservation,onStatus=()=>{},intervalMs=2000,signal,env=globalThis,consent=false}={}){
 if(consent!==true||typeof onObservation!=='function'||!Number.isFinite(intervalMs)||intervalMs<1000)throw new Error('Explicit consent and valid sampling configuration required');
 const adapter=createBrowserNetworkAdapter(env);
 let stopped=false,timer;
 const stop=()=>{stopped=true;clearTimeout(timer);signal?.removeEventListener('abort',stop);};
 async function tick(){
  if(stopped||signal?.aborted)return stop();
  try{
   const p=await adapter.probe();
   if(stopped)return;
   onStatus({available:p.available,metrics:p.metrics});
   for(const metric of p.available?p.metrics:[]){
    if(stopped||signal?.aborted)break;
    const s=await adapter.read(metric);
    if(stopped||signal?.aborted)break;
    onObservation({...s,metric,source:adapter.id,evidenceClass:'DERIVED',researchOnly:true,physiologicalAttribution:'UNVERIFIED'});
   }
  }catch{if(!stopped)onStatus({available:false,metrics:[]});}
  finally{if(!stopped&&!signal?.aborted)timer=setTimeout(tick,intervalMs);}
 }
 signal?.addEventListener('abort',stop,{once:true});
 void tick();
 return stop;
}
