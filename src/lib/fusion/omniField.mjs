// Research only: fuse independently supplied position constraints in a common local metric frame.
// No raw RSSI-to-position conversion; no occupancy or safe-route claims.
export function fusePositionConstraints(observations,{frame,now=Date.now(),maxAgeMs=5000}={}){
 if(typeof frame!=='string'||!frame||!Number.isFinite(now)||!Number.isFinite(maxAgeMs)||maxAgeMs<=0)return {status:'UNAVAILABLE'};
 const groups=new Map();
 for(const o of observations??[]){
  if(o?.authorized!==true||o.calibrated!==true||o.frame!==frame||typeof o.sourceGroup!=='string'||!o.sourceGroup||typeof o.evidenceId!=='string'||!o.evidenceId||!Number.isFinite(o.timestamp)||o.timestamp>now||now-o.timestamp>maxAgeMs||!Array.isArray(o.xyz)||o.xyz.length!==3||!o.xyz.every(Number.isFinite)||!Number.isFinite(o.sigmaM)||o.sigmaM<0.01||o.sigmaM>1e6)continue;
  const previous=groups.get(o.sourceGroup);
  if(!previous||o.timestamp>previous.timestamp)groups.set(o.sourceGroup,o);
 }
 const rows=[...groups.values()];
 if(rows.length<2||new Set(rows.map(o=>o.evidenceId)).size!==rows.length)return {status:'INSUFFICIENT_EVIDENCE'};
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const a=rows[i],b=rows[j];
  if(Math.hypot(...a.xyz.map((v,k)=>v-b.xyz[k]))>3*Math.hypot(a.sigmaM,b.sigmaM))return {status:'CONFLICT',evidenceIds:rows.map(o=>o.evidenceId)};
 }
 const weights=rows.map(o=>1/o.sigmaM**2),sum=weights.reduce((a,b)=>a+b,0);
 const xyz=[0,1,2].map(k=>rows.reduce((a,o,i)=>a+o.xyz[k]*weights[i]/sum,0));
 if(!xyz.every(Number.isFinite))return {status:'UNAVAILABLE'};
 return {status:'CANDIDATE',frame,xyz,uncertaintyFloorM:Math.max(...rows.map(o=>o.sigmaM)),evidenceIds:rows.map(o=>o.evidenceId),evidenceClass:'DERIVED',researchOnly:true,occupancy:'UNKNOWN',routeSafety:'UNVERIFIED'};
}
