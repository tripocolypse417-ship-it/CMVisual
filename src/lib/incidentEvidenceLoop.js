// Single read-only orchestration boundary. No sensor activation, merges, or operational locks.
import {challengeVictimHypothesis} from "./victimChallengeLab.js";
import {planNextEvidence} from "./activeEvidencePlanner.js";
export function evaluateIncidentEvidence({incidentId,observations=[],hypotheses=[],sensors=[]}={},now=Date.now()) {
  if (typeof incidentId!=="string" || !incidentId.trim() || !Array.isArray(observations)) {
    return {status:"UNKNOWN",reason:"invalid_incident_input",lock:false,actions:[]};
  }
  const scoped=observations.filter(o=>o && o.incidentId===incidentId);
  const rejected=observations.length-scoped.length;
  const challenge=challengeVictimHypothesis(scoped,now);
  const plan=planNextEvidence({incidentId,hypotheses,sensors});
  const evidenceIds=challenge.eventIds || [];
  return Object.freeze({
    incidentId,status:challenge.status,lock:false,operationallyValidated:false,
    challengeReasons:challenge.reasons,sourceCount:challenge.sourceCount||0,
    evidenceIds,rejectedCrossIncident:rejected,
    actions:plan.recommendations,
    planningStatus:plan.status,
    replay:Object.freeze({incidentId,evidenceIds,generatedAt:now,classification:"derived",immutableLedgerWrite:false})
  });
}
