/**
 * WaveRadar capability registry.
 *
 * Capabilities describe what the current evidence stack is allowed to expose.
 * A capability is never considered operational merely because a model or
 * adapter exists; validation gates determine eligibility.
 */

export const CAPABILITY_STATUS = Object.freeze({
  AVAILABLE: 'AVAILABLE',
  DEGRADED: 'DEGRADED',
  EXPERIMENTAL: 'EXPERIMENTAL',
  BLOCKED: 'BLOCKED',
  UNKNOWN: 'UNKNOWN',
});

export const CAPABILITIES = Object.freeze({
  VISUAL_DETECTION: {
    id: 'visual-detection',
    label: 'Camera object/person detection',
    evidence: ['CAMERA'],
    status: CAPABILITY_STATUS.UNKNOWN,
    output: 'DETECTION',
  },
  VISUAL_TRACKING: {
    id: 'visual-tracking',
    label: 'Visual track continuity',
    evidence: ['CAMERA', 'IMU'],
    status: CAPABILITY_STATUS.UNKNOWN,
    output: 'TRACK',
  },
  WIFI_RTT_RANGE: {
    id: 'wifi-rtt-range',
    label: 'Wi-Fi RTT measured ranging',
    evidence: ['WIFI_RTT'],
    status: CAPABILITY_STATUS.UNKNOWN,
    output: 'RANGE',
  },
  DEPTH_MAPPING: {
    id: 'depth-mapping',
    label: 'Depth/surface mapping',
    evidence: ['AR_DEPTH'],
    status: CAPABILITY_STATUS.UNKNOWN,
    output: 'GEOMETRY',
  },
  THERMAL_MAPPING: {
    id: 'thermal-mapping',
    label: 'Thermal spatial mapping',
    evidence: ['THERMAL'],
    status: CAPABILITY_STATUS.EXPERIMENTAL,
    output: 'THERMAL_FIELD',
  },
  MMWAVE_RANGE_MOTION: {
    id: 'mmwave-range-motion',
    label: 'mmWave range/motion sensing',
    evidence: ['MMWAVE'],
    status: CAPABILITY_STATUS.EXPERIMENTAL,
    output: 'RANGE_MOTION',
  },
  RF_CSI_RESEARCH: {
    id: 'rf-csi-research',
    label: 'RF/CSI environmental research',
    evidence: ['WIFI'],
    status: CAPABILITY_STATUS.EXPERIMENTAL,
    output: 'ENVIRONMENTAL_FEATURES',
  },
  COOPERATIVE_LOCALIZATION: {
    id: 'cooperative-localization',
    label: 'Cooperative device localization',
    evidence: ['CAMERA', 'WIFI_RTT', 'UWB', 'BLUETOOTH'],
    status: CAPABILITY_STATUS.UNKNOWN,
    output: 'TEAM_POSITION',
  },
  TRAJECTORY_PREDICTION: {
    id: 'trajectory-prediction',
    label: 'Trajectory prediction',
    evidence: ['TRACK'],
    status: CAPABILITY_STATUS.UNKNOWN,
    output: 'PREDICTION',
  },
});

export function getCapability(id) {
  return Object.values(CAPABILITIES).find(c => c.id === id) || null;
}

// Fail closed until a separately verified evidence and validation authority exists.
export function evaluateCapability(id, evidence = [], context = {}) {
  const capability = getCapability(id);
  const base = {eligible:false, operational:false, validationStatus:'NOT_INDEPENDENTLY_VALIDATED', integrityStatus:'UNASSESSED'};
  if (!capability) return {...base,status:CAPABILITY_STATUS.UNKNOWN,runtimeStatus:'UNKNOWN',reason:'UNKNOWN_CAPABILITY'};
  const result = {...base,capability,implementationStatus:'DECLARED_RESEARCH_CAPABILITY',status:capability.status,runtimeStatus:'UNKNOWN',missingEvidence:[...capability.evidence]};
  const reports = Array.isArray(evidence) ? evidence : [];
  const now = context?.nowMs;
  const scope = [context?.deviceId,context?.buildId];
  if (!Number.isFinite(now) || !scope.every(v=>typeof v==='string'&&v.trim())) return {...result,reason:'LIVE_CONTEXT_REQUIRED'};
  const states = capability.evidence.map(modality=>{
    const matches = reports.filter(r=>r&&typeof r==='object'&&r.modality===modality&&r.deviceId===scope[0]&&r.buildId===scope[1]);
    if(matches.length!==1) return {modality,state:matches.length?'CONFLICT':'UNKNOWN'};
    const r=matches[0];
    if(r.supported===false) return {modality,state:'UNSUPPORTED'};
    if(r.authorized===false||r.permission==='DENIED') return {modality,state:'BLOCKED'};
    if(r.health==='FAILED') return {modality,state:'FAILED'};
    if(r.supported!==true||r.authorized!==true||r.permission!=='GRANTED'||r.health!=='HEALTHY'||typeof r.sourceId!=='string'||!r.sourceId.trim()||!Number.isInteger(r.sampleCount)||r.sampleCount<1||!Number.isFinite(r.sampleReceivedAtMs)||typeof r.sampleId!=='string'||!r.sampleId.trim()) return {modality,state:'UNKNOWN'};
    const age=now-r.sampleReceivedAtMs;
    // Conservative research freshness bound, not a qualified real-world safety threshold.
    if(age<0||age>5000) return {modality,state:'STALE_OR_CLOCK_INVALID'};
    return {modality,state:'REPORTED_RECENT_UNVERIFIED'};
  });
  const missing=states.filter(s=>s.state!=='REPORTED_RECENT_UNVERIFIED').map(s=>s.modality);
  // Reports are untrusted metadata. No report or caller-supplied "validated" flag can authorize an operational capability.
  return {...result,runtimeStatus:missing.length?'INCOMPLETE_OR_BLOCKED':'REPORTED_RECENT_UNVERIFIED',missingEvidence:missing,sourceStates:states,reason:missing.length?'RUNTIME_EVIDENCE_INCOMPLETE':'INDEPENDENT_VALIDATION_REQUIRED'};
}
