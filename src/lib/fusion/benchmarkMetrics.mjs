// Offline benchmark metrics; inputs must share units and independent reference coordinates.
export function scorePositions(rows) {
 if (!Array.isArray(rows) || !rows.length) throw new Error("No reference samples");
 const errors=rows.map(({estimate,reference})=>{
  if(!Array.isArray(estimate)||!Array.isArray(reference)||estimate.length!==3||reference.length!==3||![...estimate,...reference].every(Number.isFinite)) throw new Error("Invalid 3D sample");
  return Math.hypot(...estimate.map((v,i)=>v-reference[i]));
 }).sort((a,b)=>a-b);
 return {count:errors.length,rmse:Math.sqrt(errors.reduce((s,e)=>s+e*e,0)/errors.length),mean:errors.reduce((s,e)=>s+e,0)/errors.length,p95:errors[Math.ceil(.95*errors.length)-1]};
}
export function compareFusion(baseline,fused){
 if(!Array.isArray(baseline)||!Array.isArray(fused)||!baseline.length||baseline.length!==fused.length) throw new Error("Unpaired samples");
 for(let i=0;i<baseline.length;i++) if(JSON.stringify(baseline[i].reference)!==JSON.stringify(fused[i].reference)||!baseline[i].id||baseline[i].id!==fused[i].id) throw new Error("Reference mismatch");
 const ids=new Set();
 for(const row of baseline){
  if(typeof row.id!=='string'||!row.id.trim()||ids.has(row.id)) throw new Error("Invalid or duplicate sample ID");
  ids.add(row.id);
 }
 const b=scorePositions(baseline),f=scorePositions(fused);
 return {baseline:b,fused:f,rmseReduction:b.rmse-f.rmse};
}
