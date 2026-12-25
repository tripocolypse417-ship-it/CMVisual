// Research-only cooperative notification projection. No transport or delivery claims.
export function projectCriticalNotices(events, {incidentId, recipientId, asOf}) {
  if (!incidentId || !recipientId || !Number.isFinite(asOf)) throw new TypeError('invalid context');
  const notices = new Map(), conflicts = new Set(), acknowledgments = [];
  for (const e of events) {
    if (!e || e.incidentId !== incidentId || e.authorized !== true ||
        e.evidenceClass === 'simulated' || !['measured','derived','inferred','predicted'].includes(e.evidenceClass) ||
        !Number.isFinite(e.knownAt) || e.knownAt > asOf) continue;
    if (e.kind === 'notice' && typeof e.id === 'string' && e.id && Array.isArray(e.recipients) &&
        e.recipients.includes(recipientId) && Number.isFinite(e.expiresAt) && e.expiresAt > e.knownAt &&
        ['critical','urgent','advisory'].includes(e.priority)) {
      const key = JSON.stringify([e.knownAt,e.expiresAt,e.priority,e.evidenceClass,e.sourceId,e.recipients.slice().sort()]);
      if (notices.has(e.id) && notices.get(e.id).key !== key) {
        conflicts.add(e.id);
        if (key < notices.get(e.id).key) notices.set(e.id,{key,e});
      }
      else notices.set(e.id,{key,e});
    }
    if (e.kind === 'ack' && e.actorId === recipientId && e.evidenceClass === 'measured') acknowledgments.push(e);
  }
  return [...notices.values()].map(({e}) => ({
    id:e.id, priority:conflicts.has(e.id)?'critical':e.priority, evidenceClass:conflicts.has(e.id)?null:e.evidenceClass, sourceId:conflicts.has(e.id)?null:e.sourceId ?? null,
    knownAt:e.knownAt, expiresAt:e.expiresAt,
    state:conflicts.has(e.id)?'CONFLICT':e.expiresAt<=asOf?'EXPIRED':
      acknowledgments.some(a=>a.noticeId===e.id && a.knownAt>=e.knownAt && a.knownAt<e.expiresAt)?'ACK_RECORDED':'ACK_UNKNOWN',
    deliveryVerified:false, operationallyApproved:false
  })).sort((a,b)=>['critical','urgent','advisory'].indexOf(a.priority)-['critical','urgent','advisory'].indexOf(b.priority)||a.knownAt-b.knownAt||a.id.localeCompare(b.id));
}
