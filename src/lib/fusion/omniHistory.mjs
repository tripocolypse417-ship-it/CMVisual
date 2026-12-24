// Research-only timeline. Earliest observation is not ignition or cause.
export function buildIncidentTimeline(records,{incidentAt,siteId,asOf,requireReceiptTime=false}={}){
 if(typeof siteId!=='string'||!siteId||!Number.isFinite(incidentAt)||!Number.isFinite(asOf)||incidentAt>asOf)return {status:'UNAVAILABLE'};
 const accepted=[],seen=new Set(),conflicts=new Set();
 for(const r of records??[]){
  if(r?.authorized!==true||r.siteId!==siteId||typeof r.evidenceId!=='string'||!r.evidenceId||typeof r.source!=='string'||!r.source||!Number.isFinite(r.timestamp)||r.timestamp>asOf||(requireReceiptTime&&!Number.isFinite(r.receivedAt))||(r.receivedAt!==undefined&&(!Number.isFinite(r.receivedAt)||r.receivedAt>asOf))||!['MEASURED','DERIVED','INFERRED','SIMULATED'].includes(r.evidenceClass)||typeof r.metric!=='string'||!Number.isFinite(r.value)||typeof r.unit!=='string')continue;
  if(seen.has(r.evidenceId)){conflicts.add(r.evidenceId);continue;}
  seen.add(r.evidenceId);
  accepted.push({evidenceId:r.evidenceId,source:r.source,timestamp:r.timestamp,evidenceClass:r.evidenceClass,metric:r.metric,value:r.value,unit:r.unit});
 }
 const ordered=accepted.filter(r=>!conflicts.has(r.evidenceId)).sort((a,b)=>a.timestamp-b.timestamp);
 const baseline=ordered.filter(r=>r.timestamp<incidentAt&&r.evidenceClass==='MEASURED');
 const incident=ordered.filter(r=>r.timestamp>=incidentAt&&r.evidenceClass==='MEASURED');
 return {status:baseline.length?'BASELINE_AVAILABLE':'BASELINE_UNAVAILABLE',siteId,incidentAt,baseline,incident,researchEvidence:ordered.filter(r=>r.evidenceClass!=='MEASURED'),conflictingEvidenceIds:[...conflicts],ignitionLocation:'UNDETERMINED',fireCause:'UNDETERMINED',researchOnly:true};
}
