// Research-only rescue lifecycle projection. Not an operational decision engine.
// Input events must already be authenticated and admitted by the evidence gateway.
export function projectRescue(events) {
  const records = new Map(), seen = new Map();
  for (const e of events) {
    if (!e || !['id','incidentId','victimId','type'].every(k=>typeof e[k]==='string' && e[k].trim()) || !Number.isSafeInteger(e.sequence) || e.sequence<0) throw Error('INVALID_EVENT');
    const signature=JSON.stringify(e);
    if(seen.has(e.id)){if(seen.get(e.id)!==signature) throw Error('EVENT_COLLISION');continue;}
    seen.set(e.id,signature);
    const key=JSON.stringify([e.incidentId,e.victimId]);
    const r=records.get(key) || {incidentId:e.incidentId,victimId:e.victimId,stage:'UNRESOLVED',tracking:'UNKNOWN',sequence:-1};
    if(e.sequence<=r.sequence) throw Error('OUT_OF_ORDER');
    switch(e.type){
      case 'DISCOVER': if(r.sequence!==-1) throw Error('ALREADY_DISCOVERED'); break;
      case 'OBSERVE_POSITION': {
        if(r.sequence<0 || r.stage==='SAFE_HANDOFF') throw Error('TRACK_NOT_ACTIVE');
        const p=e.position;
        if(!p || !Array.isArray(p.xyz) || p.xyz.length!==3 || !p.xyz.every(Number.isFinite) || p.units!=='m' || typeof p.frame!=='string' || !p.frame.trim() || !Number.isFinite(p.uncertaintyM) || p.uncertaintyM<=0 || !Number.isSafeInteger(p.observedAtMs) || p.observedAtMs<0 || !['MEASURED','DERIVED'].includes(p.evidenceClass) || typeof e.evidenceRef!=='string' || !e.evidenceRef.trim()) throw Error('INVALID_POSITION');
        if(r.lastPosition && (p.frame!==r.lastPosition.frame || p.observedAtMs<=r.lastPosition.observedAtMs)) throw Error('POSITION_FRAME_OR_TIME_CONFLICT');
        r.lastPosition={xyz:[...p.xyz],units:p.units,frame:p.frame,uncertaintyM:p.uncertaintyM,observedAtMs:p.observedAtMs,evidenceClass:p.evidenceClass,evidenceRef:e.evidenceRef};
        r.tracking='OBSERVATION_RECORDED'; break;
      }
      case 'TRACK_LOST': if(r.sequence<0) throw Error('NOT_DISCOVERED'); r.tracking='LAST_KNOWN_OR_UNKNOWN'; break;
      case 'RECOVERED': if(r.sequence<0 || r.stage!=='UNRESOLVED' || e.confirmation!=='HUMAN_ATTESTED' || !e.evidenceRef) throw Error('RECOVERY_UNCONFIRMED'); r.stage='RECOVERED'; break;
      case 'SAFE_HANDOFF': if(r.stage!=='RECOVERED' || e.confirmation!=='HUMAN_ATTESTED' || !e.evidenceRef) throw Error('HANDOFF_UNCONFIRMED'); r.stage='SAFE_HANDOFF'; break;
      default: throw Error('UNKNOWN_EVENT');
    }
    r.sequence=e.sequence; records.set(key,r);
  }
  return [...records.values()];
}
