export function assessMotion(sample,{active,startedAt,now,maxAgeMs=2000}={}){
 const unavailable=status=>({status,ageMs:null,axes:null,victimEvidence:false});
 if(!active)return unavailable('OFF');
 if(![startedAt,now,maxAgeMs].every(Number.isSafeInteger)||startedAt<0||now<startedAt||maxAgeMs<0)return unavailable('CLOCK_INVALID');
 if(!sample||!Number.isSafeInteger(sample.timestamp)||sample.timestamp<=startedAt||![sample.x,sample.y,sample.z].every(Number.isFinite))return unavailable('AWAITING_SAMPLE');
 if(sample.timestamp>now)return unavailable('CLOCK_INVALID');
 const ageMs=now-sample.timestamp;
 return {status:ageMs>maxAgeMs?'STALE':'RECENT',ageMs,axes:ageMs>maxAgeMs?null:[sample.x,sample.y,sample.z],victimEvidence:false};
}
