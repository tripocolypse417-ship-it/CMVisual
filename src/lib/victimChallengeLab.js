// Read-only challenge layer: never upgrades a candidate to an operational target lock.
import { buildVictimCandidate } from "./victimEvidenceGate.js";
export function challengeVictimHypothesis(observations, now = Date.now()) {
  const result = buildVictimCandidate(observations, now);
  const reasons = [];
  if (result.status === "UNKNOWN") reasons.push(result.reason || "insufficient_evidence");
  if (result.status === "CANDIDATE_UNVERIFIED") reasons.push("independent_corroboration_required");
  if (result.status === "CORROBORATED_CANDIDATE") reasons.push("physical_target_validation_required");
  return Object.freeze({ ...result, lock: false, operationallyValidated: false, reasons, reviewRequired: true });
}
export function runVirtualVictimLab(now = Date.now()) {
  const base = {eventId:"lab-1",sourceId:"camera-1",rawEvidenceId:"lab-raw-1",modality:"camera",evidenceClass:"measured",authorized:true,observedAt:now-1000,coordinateFrame:"lab",position:[0,0,0],uncertaintyMeters:1,integrityStatus:"verified"};
  const second = {...base,eventId:"lab-2",sourceId:"radar-1",rawEvidenceId:"lab-raw-2",modality:"radar",independentValidation:"verified"};
  const cases = [
    {name:"single_sensor",observations:[base],expected:"CANDIDATE_UNVERIFIED"},
    {name:"corroborated_candidate",observations:[base,second],expected:"CORROBORATED_CANDIDATE"},
    {name:"spatial_conflict",observations:[base,{...second,position:[50,0,0]}],expected:"UNKNOWN"},
    {name:"simulation_isolation",observations:[{...base,simulated:true}],expected:"UNKNOWN"},
    {name:"sensor_dropout",observations:[],expected:"UNKNOWN"},
    {name:"stale_observation",observations:[{...base,observedAt:now-60000}],expected:"UNKNOWN"},
    {name:"unverified_integrity",observations:[{...base,integrityStatus:"unverified"}],expected:"UNKNOWN"}
  ];
  return cases.map(test => {
    const actual = challengeVictimHypothesis(test.observations, now);
    return {name:test.name,passed:actual.status===test.expected && actual.lock===false,expected:test.expected,actual:actual.status,simulated:true};
  });
}
