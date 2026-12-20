import { projectAuthorizedSensorIncident } from './projectAuthorizedSensorIncident.js';

/**
 * Experimental 3D spatial alignment and uncertainty-aware clustering.
 * Only explicitly calibrated local/world Cartesian observations participate.
 * No device-frame guesses, GNSS degree-to-meter conversion, victim inference,
 * automatic identity association, or operational approval.
 */
export function projectSpatialFusion(packets, incidentId, asOf, options = {}) {
  const { simulation = false } = options;
  const base = projectAuthorizedSensorIncident(packets, incidentId, asOf, { simulation });
  const maxSkewMs = options.maxSkewMs ?? 1000;
  const maxDistanceMeters = options.maxDistanceMeters ?? 2;
  if (!Number.isFinite(maxSkewMs) || maxSkewMs < 0 || !Number.isFinite(maxDistanceMeters) || maxDistanceMeters <= 0) throw new TypeError('Invalid fusion bounds');
  const transforms = options.transforms ?? {};
  const candidates = [];
  const excluded = [];
  for (const e of base.layers.worldModel) {
    const m = e.data?.measurement;
    const p = m?.positionMeters;
    const key = e.source + ':' + (e.data?.modality ?? '');
    if (!Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite) || !m?.targetId || typeof m.targetId !== 'string') {
      excluded.push({ eventId:e.eventId, reason:'no_explicit_cartesian_target' }); continue;
    }
    if (!Number.isFinite(e.uncertainty) || e.uncertainty <= 0) {
      excluded.push({ eventId:e.eventId, reason:'missing_positive_uncertainty' }); continue;
    }
    let xyz = [...p];
    if (e.coordinateFrame === 'device') {
      excluded.push({ eventId:e.eventId, reason:'device_frame_unaligned' }); continue;
    }
    if (e.coordinateFrame === 'local') {
      const t = transforms[e.source];
      if (!t || !Array.isArray(t.translationMeters) || t.translationMeters.length !== 3 || !t.translationMeters.every(Number.isFinite) || !Array.isArray(t.rotationWorldFromLocal) || t.rotationWorldFromLocal.length !== 9 || !t.rotationWorldFromLocal.every(Number.isFinite) || t.calibrationVersion !== m.transformCalibrationVersion) {
        excluded.push({ eventId:e.eventId, reason:'missing_calibrated_transform' }); continue;
      }
      const R=t.rotationWorldFromLocal;
      const determinant=R[0]*(R[4]*R[8]-R[5]*R[7])-R[1]*(R[3]*R[8]-R[5]*R[6])+R[2]*(R[3]*R[7]-R[4]*R[6]);
      const dot=(a,b)=>R[a]*R[b]+R[a+1]*R[b+1]+R[a+2]*R[b+2];
      if (Math.abs(determinant-1)>1e-3 || [0,1,2].some(i=>Math.abs(dot(3*i,3*i)-1)>1e-3) || Math.abs(dot(0,3))>1e-3 || Math.abs(dot(0,6))>1e-3 || Math.abs(dot(3,6))>1e-3) {
        excluded.push({ eventId:e.eventId, reason:'invalid_rigid_transform' }); continue;
      }
      xyz=[0,1,2].map(i=>R[3*i]*p[0]+R[3*i+1]*p[1]+R[3*i+2]*p[2]+t.translationMeters[i]);
    }
    candidates.push({ eventId:e.eventId, source:e.source, targetId:m.targetId, xyz, variance:e.uncertainty**2, timestamp:e.timestamp, ageMs:e.ageMs, stale:e.stale });
  }
  // Conservative grouping: same externally assigned target, unique sources,
  // time window, distance bound. No inferred association.
  candidates.sort((a,b)=>a.targetId.localeCompare(b.targetId)||a.timestamp.localeCompare(b.timestamp)||a.eventId.localeCompare(b.eventId));
  const groups=[];
  for (const c of candidates) {
    let g=groups.find(g=>g.targetId===c.targetId && !g.items.some(i=>i.source===c.source) && g.items.every(i=>Math.abs(Date.parse(i.timestamp)-Date.parse(c.timestamp))<=maxSkewMs && Math.hypot(...i.xyz.map((v,j)=>v-c.xyz[j]))<=maxDistanceMeters));
    if (!g) {g={targetId:c.targetId,items:[]};groups.push(g);}
    g.items.push(c);
  }
  const spatial = groups.map((g,index)=>{
    const weights=g.items.map(i=>1/i.variance);
    const sum=weights.reduce((a,b)=>a+b,0);
    const positionMeters=[0,1,2].map(j=>g.items.reduce((s,i,k)=>s+i.xyz[j]*weights[k],0)/sum);
    return { id:g.targetId+':'+index, targetId:g.targetId, positionMeters, uncertaintyMeters:Math.sqrt(1/sum), contributingEventIds:g.items.map(i=>i.eventId), distinctSources:g.items.length, evidenceClass:simulation?'simulated':'derived', inputEvidenceClass:simulation?'simulated':'measured', independentlyVerified:false, stale:g.items.some(i=>i.stale), coordinateFrame:'world', method:'inverse_variance_weighted_prototype' };
  });
  return { ...base, spatial, excluded, fusionValidated:false, operationallyApproved:false };
}
