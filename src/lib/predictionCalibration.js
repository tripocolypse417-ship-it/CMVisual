/**
 * Strict, descriptive forecast-vs-observation comparison.
 * Only integrity-verified measured observations with explicit timestamps are
 * eligible. This is not probabilistic calibration or a safety certification.
 */
const HORIZONS = [1000, 3000, 5000];
const finite = value => typeof value === 'number' && Number.isFinite(value);

function timestamp(value) {
  if (finite(value)) return value;
  if (typeof value !== 'string' || !value.trim()) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function point(value) {
  if (!value || !finite(value.x) || !finite(value.z)) return null;
  return { x: value.x, z: value.z };
}

function distance(a, b) {
  const p = point(a), q = point(b);
  return p && q ? Math.hypot(p.x - q.x, p.z - q.z) : null;
}

export function evaluatePredictionCalibration(predictions, observations, {
  horizons = HORIZONS, toleranceMs = 1200, evaluatedAt = Date.now(),
} = {}) {
  const preds = Array.isArray(predictions) ? predictions : [];
  const obs = Array.isArray(observations) ? observations : [];
  const byTrack = new Map();
  const excluded = { missingTimestamp: 0, unverifiedEvidence: 0, invalidPosition: 0 };

  for (const observation of obs) {
    const id = String(observation?.trackId ?? observation?.id ?? '');
    const position = point(observation?.derivedTrack?.position ?? observation?.position);
    const observedAt = timestamp(observation?.derivedTrack?.lastSeenAt ?? observation?.observedAt ?? observation?.timestamp);
    if (!id || observedAt == null) { excluded.missingTimestamp++; continue; }
    if (observation?.evidenceClass !== 'MEASURED' || observation?.integrityState !== 'VERIFIED') {
      excluded.unverifiedEvidence++; continue;
    }
    if (!position) { excluded.invalidPosition++; continue; }
    if (!byTrack.has(id)) byTrack.set(id, []);
    byTrack.get(id).push({ observedAt, position });
  }

  for (const history of byTrack.values()) history.sort((a, b) => a.observedAt - b.observedAt);
  const samples = [];
  for (const prediction of preds) {
    const id = String(prediction?.trackId ?? '');
    const generatedAt = timestamp(prediction?.generatedAt);
    if (!id || generatedAt == null) continue;
    const history = byTrack.get(id) ?? [];
    for (const horizonMs of horizons) {
      const forecast = prediction?.horizons?.find(item => item?.horizonMs === horizonMs);
      const targetAt = generatedAt + horizonMs;
      const forecastPosition = point(forecast?.position);
      const uncertaintyM = forecast?.uncertaintyM;
      if (!forecastPosition || !finite(uncertaintyM) || uncertaintyM < 0) continue;
      let best = null;
      for (const sample of history) {
        const deltaMs = Math.abs(sample.observedAt - targetAt);
        if (deltaMs <= toleranceMs && (!best || deltaMs < best.deltaMs)) best = { ...sample, deltaMs };
      }
      if (!best) continue;
      const errorM = distance(forecastPosition, best.position);
      samples.push({
        trackId: id, horizonMs, targetAt, matchedObservedAt: best.observedAt,
        matchDeltaMs: best.deltaMs, errorM, reportedUncertaintyM: uncertaintyM,
        within2xReportedUncertainty: errorM <= uncertaintyM * 2,
      });
    }
  }

  const count = samples.length;
  const meanAbsoluteErrorM = count ? samples.reduce((sum, row) => sum + row.errorM, 0) / count : null;
  const within2xReportedUncertaintyPct = count
    ? samples.filter(row => row.within2xReportedUncertainty).length / count * 100 : null;
  return {
    status: count ? 'DESCRIPTIVE_COMPARISON_ONLY' : 'INSUFFICIENT_VERIFIED_SAMPLES',
    samples, count, meanAbsoluteErrorM, within2xReportedUncertaintyPct,
    excluded, evaluatedAt,
    calibrationClaimAllowed: false,
    limitations: [
      'Requires integrity-verified measured observations with explicit measurement timestamps',
      'Coverage against reported uncertainty is descriptive, not statistical calibration',
      'Track identity continuity and independent ground truth remain separate validation requirements',
    ],
  };
}
