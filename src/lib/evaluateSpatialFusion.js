import { projectSpatialFusion } from './projectSpatialFusion.js';

/**
 * Experimental replayable ground-truth evaluation. Reference coordinates must
 * be independently measured and explicitly supplied; no synthetic reference
 * is represented as physical validation.
 */
export function evaluateSpatialFusion(packets, incidentId, asOf, references, options = {}) {
  if (!Array.isArray(references)) throw new TypeError('References must be an array');
  const projection = projectSpatialFusion(packets, incidentId, asOf, options);
  const referenceMap = new Map();
  for (const ref of references) {
    if (!ref || typeof ref.targetId !== 'string' || !ref.targetId || !Array.isArray(ref.positionMeters) || ref.positionMeters.length !== 3 || !ref.positionMeters.every(Number.isFinite) || !['independent_physical','simulated'].includes(ref.referenceClass)) throw new TypeError('Invalid reference');
    if (referenceMap.has(ref.targetId)) throw new TypeError('Duplicate reference target');
    referenceMap.set(ref.targetId, ref);
  }
  const comparisons = projection.spatial.map(point => {
    const reference=referenceMap.get(point.targetId);
    if (!reference) return {targetId:point.targetId, status:'no_reference', contributingEventIds:point.contributingEventIds};
    const errorMeters=Math.hypot(...point.positionMeters.map((v,i)=>v-reference.positionMeters[i]));
    return {targetId:point.targetId,status:'compared',errorMeters,referenceClass:reference.referenceClass,contributingEventIds:point.contributingEventIds};
  });
  const physical=comparisons.filter(c=>c.status==='compared' && c.referenceClass==='independent_physical');
  const simulated=comparisons.filter(c=>c.status==='compared' && c.referenceClass==='simulated');
  const metrics=arr=>({count:arr.length,meanErrorMeters:arr.length?arr.reduce((s,c)=>s+c.errorMeters,0)/arr.length:null,maxErrorMeters:arr.length?Math.max(...arr.map(c=>c.errorMeters)):null});
  return {...projection,comparisons,referenceMetrics:{independentPhysical:metrics(physical),simulated:metrics(simulated)}, independentlyValidated:false,operationallyApproved:false};
}
