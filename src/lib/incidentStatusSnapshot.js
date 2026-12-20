// Read-only view model for WIS/HUD/Android. Never substitutes a software result for physical readiness.
import {evaluateIncidentEvidence} from "./incidentEvidenceLoop.js";
import {assessWaveRadarReadiness} from "./readinessGate.js";
export function buildIncidentStatusSnapshot({incident,readinessEvidence}={},now=Date.now()){
  const assessment=evaluateIncidentEvidence(incident,now);
  // Caller-provided statuses are provisional; they are NOT verified source records.
  // Never promote them to readiness gates without a trusted evidence-ledger adapter.
  const readiness=assessWaveRadarReadiness();
  return Object.freeze({
    schemaVersion:"waveradar.status.v1",
    incidentId:assessment.incidentId||null,
    generatedAt:now,
    evidenceStatus:assessment.status,
    operationalTargetLock:false,
    candidateEventIds:assessment.evidenceIds||[],
    suggestedMeasurements:assessment.actions||[],
    readinessStatus:readiness.status,
    readinessMissing:readiness.missing,
    readinessEvidenceConnected:false,
    physicalValidationStatus:"NOT_VERIFIED",
    presentation:"RESEARCH_ONLY",
    disclaimer:"No operational life-safety readiness or victim location claim."
  });
}
