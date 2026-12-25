// Local, transport-independent display state. Not an evidence admission service.
export function createDisplayState({ incidentId, mode = 'live' } = {}) {
  if (typeof incidentId !== 'string' || !incidentId.trim()) throw new TypeError('incidentId required');
  if (!['live', 'replay', 'training'].includes(mode)) throw new TypeError('invalid mode');
  let state = Object.freeze({ incidentId, mode, revision: 0, selectedTargetId: null });
  const listeners = new Set();
  return Object.freeze({
    getSnapshot: () => state,
    subscribe(listener) {
      if (typeof listener !== 'function') throw new TypeError('listener required');
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    apply(update) {
      if (!update || update.incidentId !== incidentId || update.mode !== mode) return { accepted: false, reason: 'SCOPE_MISMATCH' };
      if (!Number.isSafeInteger(update.revision) || update.revision <= state.revision) return { accepted: false, reason: 'STALE_OR_INVALID_REVISION' };
      if (update.revision !== state.revision + 1) return { accepted: false, reason: 'REVISION_GAP' };
      const target = update.selectedTargetId;
      if (target !== null && (typeof target !== 'string' || !target.trim())) return { accepted: false, reason: 'INVALID_TARGET' };
      state = Object.freeze({ incidentId, mode, revision: update.revision, selectedTargetId: target });
      let listenerErrors = 0;
      for (const listener of [...listeners]) {
        try { listener(); } catch { listenerErrors++; }
      }
      return { accepted: true, listenerErrors };
    },
  });
}
