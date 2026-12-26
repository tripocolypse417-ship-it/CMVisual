// Evidence-only candidate tracker. Never creates detections from RF/network metadata.
const CLASSES = new Set(["measured", "derived", "inferred", "predicted", "simulated"]);
const SOURCES = new Set(["camera", "thermal", "radar", "uwb", "acoustic", "manual"]);
export function admitVictimObservation(o, now = Date.now()) {
  if (!o || typeof o !== "object") return { admitted: false, reason: "invalid_observation" };
  if (o.simulated === true || o.evidenceClass === "simulated") return { admitted: false, reason: "simulation_isolated" };
  if (!CLASSES.has(o.evidenceClass) || !SOURCES.has(o.modality)) return { admitted: false, reason: "unsupported_evidence" };
  if (o.evidenceClass === "predicted") return { admitted: false, reason: "prediction_not_observation" };
  if (o.authorized !== true || !o.sourceId || !o.rawEvidenceId || !o.eventId) return { admitted: false, reason: "missing_provenance_or_authorization" };
  if (!Number.isFinite(o.observedAt) || o.observedAt > now + 1000 || now - o.observedAt > 30000) return { admitted: false, reason: "stale_or_invalid_time" };
  if (!o.coordinateFrame || !Array.isArray(o.position) || o.position.length !== 3 || !o.position.every(Number.isFinite)) return { admitted: false, reason: "missing_spatial_measurement" };
  if (!Number.isFinite(o.uncertaintyMeters) || o.uncertaintyMeters <= 0) return { admitted: false, reason: "missing_uncertainty" };
  if (o.integrityStatus !== "verified") return { admitted: false, reason: "integrity_unverified" };
  return { admitted: true, observation: Object.freeze({ ...o, position: Object.freeze([...o.position]) }) };
}
export function buildVictimCandidate(observations, now = Date.now()) {
  const admitted = observations.map(o => admitVictimObservation(o, now)).filter(x => x.admitted).map(x => x.observation);
  const unique = [...new Map(admitted.map(o => [o.eventId, o])).values()];
  const frames = new Set(unique.map(o => o.coordinateFrame));
  if (!unique.length || frames.size !== 1) return { status: "UNKNOWN", lock: false, reason: unique.length ? "coordinate_frame_conflict" : "no_admissible_observations" };
  const groups = new Set(unique.map(o => o.correlationGroup || o.sourceId));
  const spatiallyConsistent = unique.every((a, i) => unique.slice(i + 1).every(b =>
    Math.hypot(...a.position.map((v, k) => v - b.position[k])) <= a.uncertaintyMeters + b.uncertaintyMeters
  ));
  if (!spatiallyConsistent) return { status: "UNKNOWN", lock: false, reason: "spatial_conflict", eventIds: unique.map(o => o.eventId) };
  const independentlyValidated = unique.some(o => o.independentValidation === "verified");
  // Correlated reports and unvalidated spatial estimates cannot establish a lock.
  return { status: groups.size >= 2 && independentlyValidated ? "CORROBORATED_CANDIDATE" : "CANDIDATE_UNVERIFIED", lock: false,
    eventIds: unique.map(o => o.eventId), sourceCount: groups.size, independentlyValidated,
    lastObservedAt: Math.max(...unique.map(o => o.observedAt)), coordinateFrame: unique[0].coordinateFrame,
    uncertaintyMeters: Math.max(...unique.map(o => o.uncertaintyMeters)) };
}
