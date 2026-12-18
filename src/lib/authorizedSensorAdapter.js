/**
 * Strict authorized sensor input boundary for the experimental WIS fusion path.
 * No automatic discovery, interception, or medical inference.
 */
const allowed = new Set(['imu','gnss','thermal','camera','range','environment','drone-telemetry']);
export function normalizeSensorPacket(packet) {
  if (!packet || typeof packet !== 'object' || Array.isArray(packet)) throw new TypeError('Invalid sensor packet');
  if (!allowed.has(packet.modality)) throw new TypeError('Unsupported sensor modality');
  if (packet.authorized !== true) throw new TypeError('Sensor authorization required');
  if (!packet.incidentId || !packet.sourceId || !packet.calibrationVersion) throw new TypeError('Missing provenance');
  if (!Number.isFinite(Date.parse(packet.observedAt))) throw new TypeError('Invalid observation time');
  if (!['device','local','world'].includes(packet.coordinateFrame)) throw new TypeError('Invalid coordinate frame');
  if (!packet.measurement || typeof packet.measurement !== 'object' || Array.isArray(packet.measurement)) throw new TypeError('Invalid measurement');
  if (packet.uncertainty !== undefined && (!Number.isFinite(packet.uncertainty) || packet.uncertainty < 0)) throw new TypeError('Invalid uncertainty');
  return {
    incidentId: packet.incidentId, source: packet.sourceId, evidenceClass: 'measured',
    calibrationVersion: packet.calibrationVersion, coordinateFrame: packet.coordinateFrame,
    uncertainty: packet.uncertainty ?? null, observedAt: packet.observedAt,
    payload: { channel: 'worldModel', data: { modality: packet.modality, measurement: structuredClone(packet.measurement) } }
  };
}
