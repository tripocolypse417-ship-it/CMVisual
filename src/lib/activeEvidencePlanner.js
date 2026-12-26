// Read-only active sensing planner. Suggests authorized measurements; never controls equipment.
const VALID = new Set(["camera","thermal","radar","uwb","acoustic","manual"]);
export function planNextEvidence({hypotheses=[],sensors=[],incidentId}={}) {
  if (!incidentId || !Array.isArray(hypotheses) || !Array.isArray(sensors)) return {status:"UNKNOWN",recommendations:[]};
  const candidates = sensors.filter(s => s && VALID.has(s.modality) && s.authorized===true && s.available===true && s.calibrationStatus==="verified" && Number.isFinite(s.reliability) && s.reliability>=0 && s.reliability<=1 && Number.isFinite(s.estimatedCost) && s.estimatedCost>=0);
  const recommendations = candidates.map(s => {
    // Explicitly supplied expected information gain is a planning estimate, never a measurement.
    const gain = Number.isFinite(s.expectedInformationGain) && s.expectedInformationGain>=0 && s.expectedInformationGain<=1 ? s.expectedInformationGain : 0;
    const score = gain*s.reliability/(1+s.estimatedCost);
    return {sourceId:s.sourceId,modality:s.modality,score,estimatedInformationGain:gain,requiresOperatorAuthorization:true,action:"REQUEST_MEASUREMENT"};
  }).filter(s=>s.sourceId && s.score>0).sort((a,b)=>b.score-a.score || a.sourceId.localeCompare(b.sourceId));
  return {status:recommendations.length?"RECOMMENDATIONS_ONLY":"NO_ELIGIBLE_SENSOR",incidentId,hypothesisCount:hypotheses.length,recommendations};
}
export function assessSensorReliability(samples=[]) {
  if (!Array.isArray(samples) || samples.length===0) return {status:"UNKNOWN",reliability:null};
  // Requires independently measured reference error; model confidence alone is insufficient.
  const eligible=samples.filter(s=>s && s.independentReference===true && Number.isFinite(s.errorMeters) && s.errorMeters>=0 && Number.isFinite(s.toleranceMeters) && s.toleranceMeters>0);
  if (!eligible.length) return {status:"UNKNOWN",reliability:null};
  const passing=eligible.filter(s=>s.errorMeters<=s.toleranceMeters).length;
  return {status:"REFERENCE_BASED_ESTIMATE",reliability:passing/eligible.length,sampleCount:eligible.length};
}
