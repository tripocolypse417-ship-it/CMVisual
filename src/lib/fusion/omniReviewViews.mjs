// One versioned review projection for WIS replay and a future helmet consumer.
// No raw observations or operational guidance are projected to the helmet.
export function projectResearchViews(snapshot, evidenceHead) {
  const { timeline } = snapshot;
  const snapshotKey = JSON.stringify(['omni-review-v1', snapshot.siteId, snapshot.asOf, timeline.incidentAt, evidenceHead]);
  const ref = ({ evidenceId, source, timestamp, evidenceClass }) => ({ evidenceId, source, timestamp, evidenceClass });
  const common = { schemaVersion: 'omni-review-v1', snapshotKey, siteId: snapshot.siteId, asOf: snapshot.asOf,
    evidenceHead, researchOnly: true, operationalReady: false, independentValidation: 'NOT_ESTABLISHED' };
  return {
    command: { ...common, baselineStatus: timeline.status, baselineRefs: timeline.baseline.map(ref),
      measuredIncidentRefs: timeline.incident.map(ref), researchRefs: timeline.researchEvidence.map(ref) },
    helmet: { ...common, measuredIncidentCount: timeline.incident.length, geometry: { status: 'UNKNOWN' },
      prediction: { status: 'UNAVAILABLE' }, route: { status: 'UNAVAILABLE' } },
  };
}
