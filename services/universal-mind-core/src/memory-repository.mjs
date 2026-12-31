/**
 * Test/development-only repository. Never use as production persistence:
 * process memory is volatile and is not a backup or canonical data store.
 */
export function createMemoryRepository() {
  const records = new Map();
  const key = (ownerId, collection) => ownerId + ":" + collection;
  return Object.freeze({
    async list({ ownerId, collection, limit }) {
      return [...(records.get(key(ownerId, collection))?.values() ?? [])]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit);
    },
    async create({ ownerId, collection, record }) {
      const bucketKey = key(ownerId, collection);
      const bucket = records.get(bucketKey) ?? new Map();
      const id = record.memoryId ?? record.taskId ?? record.eventId;
      if (bucket.has(id)) {
        const error = new Error("DUPLICATE_RECORD"); error.code = "DUPLICATE_RECORD"; throw error;
      }
      const stored = Object.freeze({ ...record });
      bucket.set(id, stored);
      records.set(bucketKey, bucket);
      return stored;
    },
  });
}
