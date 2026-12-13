// Browser connection estimates are not RF measurements or physiological evidence.
export function createBrowserNetworkAdapter(env=globalThis){
 const connection=()=>env.navigator?.connection??env.navigator?.mozConnection??env.navigator?.webkitConnection;
 const fields={downlink:'Mbps',rtt:'ms'};
 return {
 id:'browser-connectivity',family:'other',
 async probe(){
  const c=connection();
  return {available:!!c&&env.navigator?.onLine===true,authorized:true,metrics:Object.keys(fields).filter(k=>Number.isFinite(c?.[k])&&c[k]>=0)};
 },
 async read(metric){
  const c=connection();
  if(!Object.hasOwn(fields,metric)||env.navigator?.onLine!==true||!Number.isFinite(c?.[metric])||c[metric]<0)throw new Error('Unavailable');
  return {value:c[metric],unit:fields[metric],timestamp:Date.now(),clock:'device-wall-clock',measurementKind:'browser-estimate'};
 }
 };
}
export function observeBrowserConnectivity(onChange,env=globalThis){
 const c=env.navigator?.connection;
 const emit=()=>onChange({online:env.navigator?.onLine===true,type:c?.type??'unknown',effectiveType:c?.effectiveType??'unknown',researchOnly:true,physiologicalAttribution:'UNVERIFIED'});
 env.addEventListener?.('online',emit);env.addEventListener?.('offline',emit);c?.addEventListener?.('change',emit);emit();
 return ()=>{env.removeEventListener?.('online',emit);env.removeEventListener?.('offline',emit);c?.removeEventListener?.('change',emit);};
}
