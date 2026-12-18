import { createHash } from 'node:crypto';
import { evaluateSpatialFusion } from './evaluateSpatialFusion.js';

/**
 * Reproducible experimental capture/replay bundle.
 * No network collection, physical validation claim, or operational decision.
 */
const canonical = value => {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',') + '}';
  return JSON.stringify(value);
};
const hash = value => createHash('sha256').update(canonical(value)).digest('hex');
export function buildFusionEvidenceBundle({incidentId,asOf,packets,references,options={}}) {
  if (typeof incidentId!=='string' || !incidentId || !Array.isArray(packets) || !Array.isArray(references)) throw new TypeError('Invalid evidence bundle');
  const projection=evaluateSpatialFusion(packets,incidentId,asOf,references,options);
  const sourceEvents=packets.map(p=>({eventId:p.eventId,sourceId:p.sourceId,observedAt:p.observedAt,modality:p.modality,coordinateFrame:p.coordinateFrame,calibrationVersion:p.calibrationVersion,uncertainty:p.uncertainty,measurement:p.measurement}));
  const report={
    schemaVersion:1,incidentId,asOf,
    inputDigestSha256:hash({incidentId,asOf,packets,references,options}),
    eventCount:packets.length,
    fusedPointCount:projection.spatial.length,
    excludedCount:projection.excluded.length,
    spatial:projection.spatial,
    excluded:projection.excluded,
    comparisons:projection.comparisons,
    referenceMetrics:projection.referenceMetrics,
    replayDigestSha256:hash({spatial:projection.spatial,excluded:projection.excluded,comparisons:projection.comparisons}),
    independentlyValidated:false,operationallyApproved:false,
    note:'Experimental software report; independently measured reference labels are not authenticated by this program.'
  };
  return report;
}
