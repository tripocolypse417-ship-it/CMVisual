// Research-only shared incident accountability summary.
import {projectRescue} from './lifecycle.mjs';
import {rescueView} from './view.mjs';
export function incidentView(events,incidentId,nowMs,maxAgeMs){
  if(typeof incidentId!=='string'||!incidentId.trim()) throw Error('INVALID_INCIDENT');
  const victims=projectRescue(events.filter(e=>e.incidentId===incidentId)).map(r=>rescueView(r,nowMs,maxAgeMs));
  return {incidentId,victims,unresolved:victims.filter(v=>v.unresolved).length,
    requiresReacquisition:victims.filter(v=>v.requiresReacquisition).length,
    recoveredAwaitingHandoff:victims.filter(v=>v.stage==='RECOVERED').length,
    confirmedHandoffs:victims.filter(v=>v.stage==='SAFE_HANDOFF').length,
    searchCoverage:'UNKNOWN',incidentClearance:'NOT_ESTABLISHED',operationallyValidated:false};
}
