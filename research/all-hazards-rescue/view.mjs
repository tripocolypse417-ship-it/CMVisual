// Shared research-only WIS/HUD/replay projection. Explicit replay clock required.
export function rescueView(record, nowMs, maxAgeMs) {
  if (!Number.isSafeInteger(nowMs)||nowMs<0||!Number.isSafeInteger(maxAgeMs)||maxAgeMs<=0) throw Error('INVALID_CLOCK_POLICY');
  const p=record.lastPosition;
  const age=p?nowMs-p.observedAtMs:null;
  const current=!!p && age>=0 && age<=maxAgeMs && record.tracking==='OBSERVATION_RECORDED' && record.stage!=='SAFE_HANDOFF';
  return {incidentId:record.incidentId,victimId:record.victimId,stage:record.stage,
    locationStatus:current?'RECENT_OBSERVATION':p?'LAST_KNOWN':'UNKNOWN',
    currentPosition:current?structuredClone(p):null,
    lastKnownPosition:p?structuredClone(p):null,
    ageMs:age, requiresReacquisition:record.stage==='UNRESOLVED'&&!current,
    unresolved:record.stage!=='SAFE_HANDOFF', operationallyValidated:false};
}
