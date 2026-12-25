// Research-only shared snapshot for live/replay consumers.
// Input must be authenticated, admitted, incident-scoped events with normalized receipt clocks.
import {incidentView} from './incident.mjs';
export function sharedSnapshot(events,{incidentId,knowledgeAtMs,maxAgeMs,clockDomain}){
 if(!Array.isArray(events)||typeof incidentId!=='string'||!incidentId.trim()||typeof clockDomain!=='string'||!clockDomain.trim()||!Number.isSafeInteger(knowledgeAtMs)||knowledgeAtMs<0||!Number.isSafeInteger(maxAgeMs)||maxAgeMs<=0) throw Error('INVALID_SNAPSHOT_POLICY');
 const scoped=events.filter(e=>e?.incidentId===incidentId);
 const admitted=[], unavailable=[];
 for(const e of scoped){
  if(e.clockDomain===clockDomain&&Number.isSafeInteger(e.receivedAtMs)&&e.receivedAtMs>knowledgeAtMs) continue;
  if(e.clockDomain!==clockDomain||!Number.isSafeInteger(e.receivedAtMs)||e.receivedAtMs<0||(e.position&&(!Number.isSafeInteger(e.position.observedAtMs)||e.position.observedAtMs>e.receivedAtMs))){unavailable.push(e.id??null);continue;}
  if(e.receivedAtMs<=knowledgeAtMs) admitted.push(e);
 }
 // Preserve original admission order; do not silently reorder conflicting lifecycle events.
 let view, integrityStatus='PROJECTED';
 try {view=incidentView(admitted,incidentId,knowledgeAtMs,maxAgeMs);} catch {
  integrityStatus='BLOCKED_EVENT_CONFLICT';
  view={incidentId,victims:[],unresolved:null,requiresReacquisition:null,recoveredAwaitingHandoff:null,confirmedHandoffs:null,searchCoverage:'UNKNOWN',incidentClearance:'NOT_ESTABLISHED',operationallyValidated:false};
 }
 return {schema:'research-shared-incident-v1',knowledgeAtMs,clockDomain,integrityStatus,view,unavailableEventIds:unavailable,geometryStatus:'UNAVAILABLE',routeStatus:'UNAVAILABLE',operationallyValidated:false};
}
