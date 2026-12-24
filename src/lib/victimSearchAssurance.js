// Experimental WIS advisory policy. Never grants an operational all-clear.
// Inputs must be scoped and authenticated by the caller; this module is not an authorization boundary.
export function assessSearchArea({incidentId, areaId, observations = [], now, maxAgeMs = 30000} = {}) {
  if (!incidentId || !areaId || !Number.isFinite(now) || !Number.isFinite(maxAgeMs) || maxAgeMs <= 0) throw new TypeError('Explicit incident, area and clock required');
  const relevant = (Array.isArray(observations) ? observations : []).filter(o => o && o.incidentId === incidentId && o.areaId === areaId && o.authorized === true && o.integrityState === 'VERIFIED' && o.state === 'CURRENT' && Number.isFinite(o.observedAt) && o.observedAt <= now && now - o.observedAt <= maxAgeMs && typeof o.eventId === 'string' && o.eventId && typeof o.sourceId === 'string' && o.sourceId && o.simulated === false);
  const counts = new Map();
  for (const o of relevant) counts.set(o.eventId, (counts.get(o.eventId) || 0) + 1);
  const candidates = relevant.filter(o => counts.get(o.eventId) === 1 && o.kind === 'POSSIBLE_PERSON' && ['MEASURED','DERIVED','INFERRED','FEDERATED_MEASURED'].includes(o.evidenceClass));
  return {incidentId, areaId, assessedAt: now, status: candidates.length ? 'POSSIBLE_VICTIM' : 'UNRESOLVED', clearanceAllowed: false, evidenceIds: candidates.map(o => o.eventId).sort(), sourceCount: new Set(candidates.map(o => o.sourceId)).size, nextAction: 'REQUEST_AUTHORIZED_SEARCH_EVIDENCE', limitation: 'No signal is not an all-clear; physical search remains necessary under incident command.'};
}
