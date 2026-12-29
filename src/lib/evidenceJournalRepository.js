import { createEvidenceLedger } from './evidenceLedger.js';

const MAX_EVENTS = 10000;
const PAGE_SIZE = 500;

/**
 * Read one incident's local journal into the canonical evidence ledger.
 * Stops safely on unavailable storage, stalled cursors or configured bounds.
 */
export function createEvidenceJournalRepository(store) {
  return Object.freeze({
    async listIncidents() {
      if (!store?.listIncidents) return { available: false, incidents: [], reason: 'STORE_UNAVAILABLE' };
      return store.listIncidents();
    },
    async loadIncident(incidentId, { maxEvents = MAX_EVENTS, pageSize = PAGE_SIZE } = {}) {
      if (typeof incidentId !== 'string' || !incidentId.trim()) throw new TypeError('incidentId is required');
      if (!Number.isSafeInteger(maxEvents) || maxEvents < 1 || maxEvents > MAX_EVENTS) throw new TypeError('maxEvents must be between 1 and 10000');
      if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > PAGE_SIZE) throw new TypeError('pageSize must be between 1 and 500');
      if (!store?.read) return { available: false, ledger: null, loadedCount: 0, hasMore: false, reason: 'STORE_UNAVAILABLE' };
      const events = [];
      let afterSequence = 0;
      const blocked = reason => ({ available: false, ledger: null, loadedCount: events.length, hasMore: false, reason });
      while (events.length < maxEvents) {
        const limit = Math.min(pageSize, maxEvents - events.length);
        const page = await store.read({ incidentId, afterSequence, limit });
        if (!page?.available) return blocked(page?.reason || 'STORE_UNAVAILABLE');
        const batch = page.events;
        const next = page.nextSequence;
        if (!Array.isArray(batch) || batch.length > limit || !Number.isSafeInteger(next)) {
          return blocked('JOURNAL_INVALID_PAGE');
        }
        if (!batch.length) {
          if (next !== afterSequence) return blocked('JOURNAL_INVALID_PAGE');
          break;
        }
        if (next <= afterSequence) return blocked('PAGINATION_CURSOR_DID_NOT_ADVANCE');
        if (batch.some(event => event?.incidentId !== incidentId)) return blocked('JOURNAL_INCIDENT_MISMATCH');
        events.push(...batch);
        afterSequence = next;
        if (batch.length < limit) break;
      }
      let hasMore = false;
      if (events.length >= maxEvents) {
        const probe = await store.read({ incidentId, afterSequence, limit: 1 });
        if (!probe?.available) return blocked(probe?.reason || 'STORE_UNAVAILABLE');
        if (!Array.isArray(probe.events) || probe.events.length > 1 || !Number.isSafeInteger(probe.nextSequence)) {
          return blocked('JOURNAL_INVALID_PAGE');
        }
        if (probe.events.length === 0) {
          if (probe.nextSequence !== afterSequence) return blocked('JOURNAL_INVALID_PAGE');
        } else {
          if (probe.nextSequence <= afterSequence) return blocked('PAGINATION_CURSOR_DID_NOT_ADVANCE');
          if (probe.events[0]?.incidentId !== incidentId) return blocked('JOURNAL_INCIDENT_MISMATCH');
          hasMore = true;
        }
      }
      return {
        available: true,
        ledger: createEvidenceLedger(events),
        loadedCount: events.length,
        hasMore,
        nextSequence: afterSequence,
      };
    },
  });
}
