// Research-only synthetic contract; no real patient records or live transport.
export function projectPrearrivalFixture({incidentId,trackId,nowMs,records=[],maxAgeMs=5000}={}){
  const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(x);
  if(!id(incidentId)||!id(trackId)||!Number.isSafeInteger(nowMs)||nowMs<0||!Number.isSafeInteger(maxAgeMs)||maxAgeMs<1||maxAgeMs>60000||!Array.isArray(records)||records.length>1000)throw new TypeError("Invalid fixture context");
  const units={respiration:"breaths/min",heartRate:"beats/min"};
  const groups=new Map();
  for(const r of records){
    if(!r||r.incidentId!==incidentId||r.trackId!==trackId||r.evidenceClass!=="SIMULATED"||!Object.hasOwn(units,r.field)||r.unit!==units[r.field]||!id(r.sourceId)||!id(r.observationId)||!Number.isSafeInteger(r.observedAtMs)||r.observedAtMs<0||r.observedAtMs>nowMs||nowMs-r.observedAtMs>maxAgeMs||r.clockDomain!=="FIXTURE_CLOCK"||!Number.isFinite(r.value)||r.value<0)continue;
    const k=JSON.stringify([r.sourceId,r.observationId]);
    const v={field:r.field,unit:r.unit,value:r.value,sourceId:r.sourceId,observationId:r.observationId,observedAtMs:r.observedAtMs,evidenceClass:"SIMULATED"};
    const serialized=JSON.stringify(v);
    if(!groups.has(k))groups.set(k,new Map());
    groups.get(k).set(serialized,v);
  }
  const readings=[...groups.values()].filter(g=>g.size===1).map(g=>g.values().next().value);
  const collisionCount=[...groups.values()].filter(g=>g.size>1).length;
  return {incidentId,trackId,mode:"SIMULATED_ONLY",operationalAuthorization:false,clinicalAuthorization:false,liveTransport:false,collisionCount,fields:Object.entries(units).map(([field,unit])=>{const values=readings.filter(r=>r.field===field).sort((a,b)=>a.observedAtMs-b.observedAtMs||a.sourceId.localeCompare(b.sourceId)||a.observationId.localeCompare(b.observationId));return {field,unit,status:values.length?"SIMULATED":"UNAVAILABLE",readings:values};})};
}
