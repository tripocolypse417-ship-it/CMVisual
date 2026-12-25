import { projectSpatialScene } from './spatialSceneProjection.js';
import { replayIncident } from './incidentReplay.js';
import { projectCriticalNotices } from './cooperativeNoticeProjection.js';

/**
 * Single, read-only incident projection consumed by WIS, world-model, sensing,
 * coordination and HUD prototypes. This is not a victim-detection system.
 */
export function projectIncident(events, incidentId, asOf, {recipientId, noticeEvents = [], sceneOptions} = {}) {
  const replay = replayIncident(events, incidentId, asOf);
  const layers = { worldModel: [], activeSensing: [], coordination: [], hud: [] };
  const allowed = new Set(Object.keys(layers));
  for (const event of replay.timeline) {
    const channel = event.payload?.channel;
    if (!allowed.has(channel)) continue;
    const item = {
      eventId: event.id, source: event.source, evidenceClass: event.evidenceClass,
      timestamp: event.timestamp, ageMs: event.ageMs, stale: event.stale,
      uncertainty: event.uncertainty ?? null, coordinateFrame: event.coordinateFrame ?? 'device',
      independentlyVerified: false,
      provenance: event.provenance ?? null,
      data: event.payload?.data ?? null
    };
    layers[channel].push(item);
  }
  return { incidentId, asOf, layers, counts: replay.counts,
    cooperativeNotices: recipientId ? projectCriticalNotices(noticeEvents, {incidentId, recipientId, asOf: Date.parse(asOf)}) : [],
    noticeContextAvailable: Boolean(recipientId),
    spatialScene: sceneOptions ? projectSpatialScene(layers.worldModel, sceneOptions) : null,
    independentlyValidated: false, operationallyApproved: false };
}
