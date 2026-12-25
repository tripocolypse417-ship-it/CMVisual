// Research-only renderer input. No coordinate transformation or validation claims.
export function projectSpatialScene(items, {frame, simulation = false} = {}) {
  if (typeof frame !== 'string' || !frame.trim() || typeof simulation !== 'boolean') throw new TypeError('Explicit scene frame and mode required');
  const geometry = [], unavailable = [];
  for (const item of items) {
    const p = item.data?.position;
    const reason = item.coordinateFrame !== frame ? 'FRAME_MISMATCH'
      : (item.evidenceClass === 'simulated') !== simulation ? 'MODE_MISMATCH'
      : item.stale ? 'STALE'
      : !simulation && (!item.provenance || item.data?.units !== 'm') ? 'PROVENANCE_OR_UNITS_MISSING'
      : !Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite) ? 'POSITION_UNAVAILABLE' : null;
    if (reason) { unavailable.push({eventId:item.eventId, reason}); continue; }
    geometry.push({eventId:item.eventId, position:[...p], evidenceClass:item.evidenceClass,
      provenance:item.provenance, uncertainty:item.uncertainty, independentlyVerified:false});
  }
  return {frame, simulation, geometry, unavailable, operationallyApproved:false};
}
