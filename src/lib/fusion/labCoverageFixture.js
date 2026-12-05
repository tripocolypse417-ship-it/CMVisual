// Synthetic lab coverage only; never imputes missing observations.
export function evaluateFixtureCoverage({expectedSlots, records}){
  if(!Array.isArray(expectedSlots)||expectedSlots.length<1||expectedSlots.length>10000||!Array.isArray(records)||records.length>10000)throw new TypeError("Bounded fixture arrays required");
  const valid=x=>Number.isSafeInteger(x)&&x>=0;
  if(expectedSlots.some(x=>!valid(x))||new Set(expectedSlots).size!==expectedSlots.length)throw new TypeError("Unique nonnegative slot IDs required");
  const expected=new Set(expectedSlots),seen=new Map();
  for(const row of records){
    if(!row||row.evidenceClass!=="SIMULATED"||!expected.has(row.slot)||typeof row.source!=="string"||!row.source||!Number.isFinite(row.value))continue;
    if(!seen.has(row.slot))seen.set(row.slot,new Map());
    const source=seen.get(row.slot);if(!source.has(row.source))source.set(row.source,new Set());source.get(row.source).add(row.value);
  }
  const slots=[...expected].sort((a,b)=>a-b).map(slot=>{
    const sources=seen.get(slot); if(!sources)return {slot,status:"UNAVAILABLE",readings:[]};
    const readings=[...sources].sort(([a],[b])=>a.localeCompare(b)).map(([source,values])=>({source,values:[...values].sort((a,b)=>a-b)}));
    return {slot,status:readings.some(r=>r.values.length>1)?"COLLISION":"SIMULATED",readings};
  });
  return {mode:"SIMULATED_ONLY",operationalAuthorization:false,slots,coverage:slots.filter(s=>s.status==="SIMULATED").length/slots.length,missing:slots.filter(s=>s.status==="UNAVAILABLE").length,collisions:slots.filter(s=>s.status==="COLLISION").length};
}
