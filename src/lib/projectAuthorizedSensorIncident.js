import { normalizeSensorPacket } from './authorizedSensorAdapter.js';
import { projectIncident } from './integratedIncidentProjection.js';

/**
 * Experimental sensor-to-incident bridge. Preserves observations; does not
 * estimate positions, detect people, or claim calibrated multi-sensor fusion.
 */
export function projectAuthorizedSensorIncident(packets, incidentId, asOf) {
  if (!Array.isArray(packets)) throw new TypeError('Packets must be an array');
  const cutoff = Date.parse(asOf);
  if (!Number.isFinite(cutoff)) throw new TypeError('Invalid projection time');
  const seen = new Set();
  const events = packets.map(packet => {
    const observation = normalizeSensorPacket(packet);
    if (observation.incidentId !== incidentId) throw new TypeError('Incident mismatch');
    if (Date.parse(observation.observedAt) > cutoff) throw new TypeError('Future observation');
    if (typeof packet.eventId !== 'string' || !packet.eventId.trim()) throw new TypeError('Missing event ID');
    if (seen.has(packet.eventId)) throw new TypeError('Duplicate sensor event ID');
    seen.add(packet.eventId);
    return {
      provenance: Object.freeze({eventId:packet.eventId,incidentId:observation.incidentId,
        sourceId:observation.source,modality:packet.modality,
        observedAt:observation.observedAt,coordinateFrame:observation.coordinateFrame,
        calibrationVersion:observation.calibrationVersion,uncertainty:observation.uncertainty,
        authorizationAsserted:true,independentlyVerified:false}),
      id: packet.eventId, incidentId, source: observation.source,
      evidenceClass: observation.evidenceClass,
      calibrationVersion: observation.calibrationVersion,
      timestamp: observation.observedAt,
      coordinateFrame: observation.coordinateFrame,
      uncertainty: observation.uncertainty,
      payload: observation.payload
    };
  });
  return projectIncident(events, incidentId, asOf);
}
