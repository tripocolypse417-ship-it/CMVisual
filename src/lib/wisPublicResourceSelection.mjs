// Advisory public resource selection. No network discovery or authorization grant.
const validPoint = p => p && Number.isFinite(p.lat) && Math.abs(p.lat)<=90 && Number.isFinite(p.lon) && Math.abs(p.lon)<=180;
export function distanceMeters(a,b) {
 if(!validPoint(a)||!validPoint(b)) throw new TypeError('Invalid WGS84 point');
 const rad=Math.PI/180, dlat=(b.lat-a.lat)*rad, dlon=(b.lon-a.lon)*rad;
 const h=Math.sin(dlat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dlon/2)**2;
 return 6371008.8*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
}
export function selectPublicResources(center,radius,resources,now) {
 if(!validPoint(center)||!Number.isFinite(radius)||radius<=0||radius>100000||!Array.isArray(resources)||resources.length>10000||!Number.isFinite(now)) throw new TypeError('Invalid query');
 // Ambiguous duplicate catalog identities must not silently override one another.
 const counts=new Map();
 for(const r of resources) if(r && typeof r.id==='string') counts.set(r.id,(counts.get(r.id)||0)+1);
 return resources.flatMap(r=>{
 if(r && counts.get(r.id)>1) return [];
 if(!r||r.access!=='PUBLIC_CATALOG' || !validPoint(r.location)||typeof r.id!=='string'||!r.id||!Number.isFinite(r.observedAt)||!Number.isFinite(r.expiresAt)||r.observedAt>now||r.expiresAt<=now||r.expiresAt<=r.observedAt||!Number.isFinite(r.locationUncertaintyM)||r.locationUncertaintyM<0) return [];
 const distance=distanceMeters(center,r.location);
 if(distance-r.locationUncertaintyM>radius) return [];
 return [{id:r.id,distanceM:distance,relation:distance+r.locationUncertaintyM<=radius?'WITHIN':'POSSIBLE_OVERLAP',status:'CATALOG_CANDIDATE',authorizationVerified:false,liveFeedVerified:false}];
 }).sort((a,b)=>a.distanceM-b.distanceM||a.id.localeCompare(b.id));
}
