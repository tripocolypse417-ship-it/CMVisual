// Research screening only; no ignition, emergency or causal determination.
export function screenChanges(records,{siteId,baselineEnd,asOf,minBaseline=10,requireReceiptTime=false}={}){
 if(typeof siteId!=='string'||!siteId||!Number.isFinite(baselineEnd)||!Number.isFinite(asOf)||baselineEnd>=asOf||!Number.isInteger(minBaseline)||minBaseline<10)return {status:'UNAVAILABLE'};
 const groups=new Map(),seen=new Set(),duplicates=new Set();
 for(const r of records??[]){
 if(r?.siteId!==siteId||r.authorized!==true||r.calibrated!==true||r.evidenceClass!=='MEASURED'||!Number.isFinite(r.timestamp)||r.timestamp>asOf||(requireReceiptTime&&!Number.isFinite(r.receivedAt))||(r.receivedAt!==undefined&&(!Number.isFinite(r.receivedAt)||r.receivedAt>asOf))||!Number.isFinite(r.value)||!['source','metric','unit','evidenceId'].every(k=>typeof r[k]==='string'&&r[k]))continue;
 if(seen.has(r.evidenceId))duplicates.add(r.evidenceId);seen.add(r.evidenceId);
 const key=JSON.stringify([r.source,r.metric,r.unit]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);
 }
 const results=[];
 for(const rows of groups.values()){
 const valid=rows.filter(r=>!duplicates.has(r.evidenceId));
 const base=valid.filter(r=>r.timestamp<baselineEnd),current=valid.filter(r=>r.timestamp>=baselineEnd).sort((a,b)=>b.timestamp-a.timestamp)[0];
 if(base.length<minBaseline||!current)continue;
 const median=a=>{const s=[...a].sort((x,y)=>x-y),i=Math.floor(s.length/2);return s.length%2?s[i]:(s[i-1]+s[i])/2;};
 const center=median(base.map(r=>r.value)),mad=median(base.map(r=>Math.abs(r.value-center)));
 const score=mad>0?Math.abs(current.value-center)/(1.4826*mad):null;
 results.push({source:current.source,metric:current.metric,unit:current.unit,baselineMedian:center,baselineMad:mad,current:current.value,score:Number.isFinite(score)?score:null,status:mad===0?'VARIABILITY_UNRESOLVED':!Number.isFinite(score)?'UNAVAILABLE':score>=5?'ANOMALY_CANDIDATE':'NO_THRESHOLD_EXCEEDANCE',evidenceIds:[...base.map(r=>r.evidenceId),current.evidenceId]});
 }
 return {status:results.length?'SCREENED':'INSUFFICIENT_EVIDENCE',results,researchOnly:true,fireCause:'UNDETERMINED',emergencyStatus:'UNDETERMINED'};
}
