import {SharedGateway} from './omega-gateway-core.mjs';
export function createOmegaSession(){
 const gateway=new SharedGateway();
 const listeners=new Set();
 let snapshot=null;
 return {
  ingest(row){
   const next=gateway.ingest(row);
   snapshot=structuredClone(next);
   for(const listener of [...listeners]){try{listener();}catch(error){console.error('OMEGA subscriber failure',error);}}
   return structuredClone(snapshot);
  },
  getSnapshot(){return snapshot===null?null:structuredClone(snapshot);},
  subscribe(listener){if(typeof listener!=='function')throw new TypeError('listener required');listeners.add(listener);return ()=>listeners.delete(listener);}
 };
}
