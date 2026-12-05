// Research-only display projection. Never authorizes a capability or diagnoses injury.
export const VITAL_FIELDS = Object.freeze({
  respiration: 'breaths/min', heartRate: 'beats/min', spo2: '%', temperature: '°C'
});
const validId = x => typeof x === 'string' && x.trim().length > 0;
const finite = Number.isFinite;
export function projectVictimView({trackId, observations = [], nowMs, maxAgeMs = 5000} = {}) {
  if (!validId(trackId) || !finite(nowMs) || !finite(maxAgeMs) || maxAgeMs <= 0)
    throw new TypeError('Explicit track and display clock required');
  const rows = Array.isArray(observations) ? observations : [];
  const scoped = rows.filter(o => o && o.trackId === trackId);
  const fields = Object.entries(VITAL_FIELDS).map(([field, unit]) => {
    const candidates = scoped.filter(o => o.field === field);
    const fresh = candidates.filter(o => finite(o.value) && o.unit === unit &&
      validId(o.sourceId) && validId(o.observationId) && finite(o.observedAtMs) &&
      o.observedAtMs <= nowMs && nowMs - o.observedAtMs <= maxAgeMs &&
      o.clockDomain === 'DISPLAY_CLOCK' &&
      ['MEASURED','DERIVED','INFERRED','SIMULATED'].includes(o.evidenceClass) &&
      o.quality === 'ACCEPTABLE');
    if (!fresh.length) return {field,unit,status:'UNAVAILABLE',value:null};
    // Preserve competing readings, never average or choose a clinical truth.
    const readings = fresh.map(o => ({value:o.value, sourceId:o.sourceId,
      observationId:o.observationId, observedAtMs:o.observedAtMs,
      evidenceClass:o.evidenceClass, status:o.evidenceClass === 'SIMULATED' ?
        'SIMULATED' : 'RESEARCH_ONLY'}));
    return {field,unit,status:readings.length > 1 ? 'MULTIPLE_READINGS' :
      readings[0].status,value:null,readings};
  });
  return {trackId,mode:'RESEARCH_ONLY',fields,medicalDiagnosis:'NOT_SUPPORTED',
    bodyGeometry:'UNAVAILABLE',operationalAuthorization:false};
}
