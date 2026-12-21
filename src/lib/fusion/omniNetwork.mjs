// Discovery does not grant connection or collection rights.
export const networkFamilies=Object.freeze(['wifi','cellular','bluetooth','uwb','ethernet','satellite','mesh','other']);
export async function discoverNetworkCapabilities(adapters=[]){
 const eligible=adapters.filter(adapter=>networkFamilies.includes(adapter?.family)&&typeof adapter.probe==='function');
 return Promise.all(eligible.map(async adapter=>{
  try{
   const p=await adapter.probe();
   return {family:adapter.family,available:p?.available===true,authorized:p?.authorized===true,metrics:Array.isArray(p?.metrics)?p.metrics.filter(m=>typeof m==='string'):[],status:p?.available===true?'DISCOVERED':'UNAVAILABLE'};
  }catch{return {family:adapter.family,available:false,authorized:false,metrics:[],status:'UNAVAILABLE'};}
 }));
}
export async function collectNetworkObservation(adapter,grant,metric){
 if(!networkFamilies.includes(adapter?.family)||typeof adapter.read!=='function'||typeof adapter.probe!=='function'||typeof adapter.id!=='string'||!adapter.id||grant?.adapterId!==adapter.id||grant?.family!==adapter.family||grant?.authorized!==true||!Number.isFinite(grant.expiresAt)||grant.expiresAt<=Date.now()||!Array.isArray(grant.metrics)||!grant.metrics.includes(metric))return {status:'UNAVAILABLE'};
 try{
  const p=await adapter.probe();
  if(p?.available!==true||p?.authorized!==true||!Array.isArray(p.metrics)||!p.metrics.includes(metric))return {status:'UNAVAILABLE'};
  const s=await adapter.read(metric);
  if(grant.expiresAt<=Date.now()||!Number.isFinite(s?.value)||!Number.isFinite(s?.timestamp)||typeof s.unit!=='string'||!s.unit||typeof s.clock!=='string'||!s.clock)return {status:'UNAVAILABLE'};
  return {status:'OBSERVED',family:adapter.family,source:adapter.id,metric,value:s.value,unit:s.unit,timestamp:s.timestamp,clock:s.clock,measurementKind:s.measurementKind??'unspecified',evidenceClass:s.measurementKind==='browser-estimate'?'DERIVED':s.measurementKind==='direct-measurement'?'MEASURED':'UNKNOWN',physiologicalAttribution:'UNVERIFIED',researchOnly:true};
 }catch{return {status:'UNAVAILABLE'};}
}
