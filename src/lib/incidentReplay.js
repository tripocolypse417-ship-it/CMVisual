/** Deterministic training-incident replay. Never promotes inference to measurement. */
import { validateObservation } from './offlineEventJournal.js';
const classes = new Set(['measured', 'derived', 'inferred', 'simulated']);
export function replayIncident(events, incidentId, asOf) {
  if (!Array.isArray(events) || !incidentId || !Number.isFinite(Date.parse(asOf))) throw new TypeError('Invalid replay input');
  const seen = new Set();
  const timeline = [];
  for (const e of events) {
    if (!e || e.incidentId !== incidentId) continue;
    if (typeof e.id !== 'string' || !e.id || seen.has(e.id)) throw new TypeError('Missing or duplicate event ID');
    seen.add(e.id);
    if (!classes.has(e.evidenceClass)) throw new TypeError('Invalid evidence class');
    validateObservation(e);
    const ms = Date.parse(e.timestamp);
    if (!Number.isFinite(ms)) throw new TypeError('Invalid event timestamp');
    if (ms > Date.parse(asOf)) continue;
    if (e.evidenceClass !== 'simulated' && (!e.source || !e.calibrationVersion)) throw new TypeError('Missing provenance');
    timeline.push({ ...e, ageMs: Date.parse(asOf) - ms, stale: Date.parse(asOf) - ms > 30000, verified: false });
  }
  timeline.sort((a,b) => Date.parse(a.timestamp)-Date.parse(b.timestamp) || a.id.localeCompare(b.id));
  return { incidentId, asOf, timeline, counts: Object.fromEntries([...classes].map(c=>[c,timeline.filter(e=>e.evidenceClass===c).length])), independentlyValidated: false };
}
