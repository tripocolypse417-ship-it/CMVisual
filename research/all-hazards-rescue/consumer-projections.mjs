import {sharedSnapshot} from './shared-snapshot.mjs';
// Research adapter only: caller must authenticate and admit events upstream.
export function projectConsumers(events, policy) {
  const snapshot = sharedSnapshot(events, policy);
  const envelope = {schema:snapshot.schema, incidentId:policy.incidentId, knowledgeAtMs:snapshot.knowledgeAtMs, clockDomain:snapshot.clockDomain, integrityStatus:snapshot.integrityStatus, operationallyValidated:false, geometryStatus:snapshot.geometryStatus, routeStatus:snapshot.routeStatus, unavailableEventIds:snapshot.unavailableEventIds, view:snapshot.view};
  return Object.fromEntries(['wis','helmet','replay'].map(name=>[name,structuredClone(envelope)]));
}
