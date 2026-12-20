// Privacy boundary for locally cached capability diagnostics. No incident evidence stored here.
export const READINESS_TTL_MS=7*24*60*60*1000;
const ALLOWED_STATES=new Set(['available','blocked','unavailable','not_verified']);
const ALLOWED_NAMES=new Set(['Secure context','Offline storage API','Camera','Location','Motion','Native spatial pose','Wireless/medical sensing','Independent physical validation','Check runner']);
export function sanitizeReadinessSnapshot(input,now=Date.now()){
 if(!input||input.schema!=='waveradar.readiness.v2'||!Number.isFinite(Date.parse(input.capturedAt)))throw Error('invalid_snapshot');
 const time=Date.parse(input.capturedAt);
 if(time>now+60000||now-time>READINESS_TTL_MS)throw Error('snapshot_expired');
 if(!Array.isArray(input.checks)||input.checks.length>20)throw Error('invalid_checks');
 const checks=input.checks.map(x=>{
  if(!x||!ALLOWED_NAMES.has(x.name)||!ALLOWED_STATES.has(x.state))throw Error('invalid_check');
  // Never persist arbitrary details: they may contain location, identifiers or errors.
  return {name:x.name,state:x.state};
 });
 return {schema:'waveradar.readiness.v2',capturedAt:new Date(time).toISOString(),checks,operationallyReady:false,independentlyValidated:false,privacy:'minimal_local_diagnostic'};
}
export function isReadinessSnapshotExpired(input,now=Date.now()){
 const t=Date.parse(input?.capturedAt);
 return !Number.isFinite(t)||t>now+60000||now-t>READINESS_TTL_MS;
}
