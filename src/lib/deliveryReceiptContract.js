/**
 * Proposed receipt v1. A syntactically valid receipt is NOT independent proof
 * of backend commit, authorization, sensor accuracy or physical validation.
 * Only the authenticated, incident-scoped Core response may supply a receipt.
 */
const nonblank = value => typeof value === 'string' && value.length > 0 && value.trim() === value;
const digestPattern = /^[a-f0-9]{64}$/;
const acceptedStatuses = new Set(['ACCEPTED_STORED', 'DUPLICATE_ALREADY_STORED']);

export function canonicalEnvelope(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + Array.from(value, canonicalEnvelope).join(',') + ']';
  if (value && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)) {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonicalEnvelope(value[key])).join(',') + '}';
  }
  throw new TypeError('Non-JSON evidence content');
}

export async function prepareEnvelope(event) {
  const canonical = canonicalEnvelope(event);
  if (!globalThis.crypto?.subtle) throw new Error('RECEIPT_DIGEST_UNAVAILABLE');
  const bytes = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  return { canonical, digest: Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('') };
}

// Preserve microseconds; never substitute source time or normalize invalid dates.
function utcTime(value) {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?Z$/.exec(value);
  if (!m || m[1].startsWith('0000')) return null;
  const ms = Date.parse(m[1] + 'Z');
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 19) !== m[1]) return null;
  return m[1] + '.' + (m[2] || '').padEnd(6, '0') + 'Z';
}

// Transport context, not a server attestation: the upstream endpoint must
// authenticate and authorize the request and persist before issuing receipts.
export function isReceiptResponseContext({ endpoint, responseUrl, responseOk, redirected, credentialUnchanged } = {}) {
  try {
    const expected = new URL(endpoint);
    return expected.protocol === 'https:' && !expected.username && !expected.password &&
      !expected.hash && !expected.search && responseOk === true && redirected === false &&
      credentialUnchanged === true && new URL(responseUrl).href === expected.href;
  } catch { return false; }
}

export function hasExplicitEventScope(event) {
  return Boolean(event && nonblank(event.event_id) && nonblank(event.incident_id) && nonblank(event.source?.device_id));
}

export function validateDeliveryReceipt(event, digest, receipt, context) {
  const reject = reason => ({ ok: false, reason });
  if (!isReceiptResponseContext(context)) return reject('RESPONSE_CONTEXT_REQUIRED');
  if (!hasExplicitEventScope(event)) return reject('EXPLICIT_EVENT_SCOPE_REQUIRED');
  if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)) return reject('RECEIPT_REQUIRED');
  if (receipt.contractVersion !== 1 || !nonblank(receipt.receiptId)) return reject('RECEIPT_ID_OR_VERSION_REQUIRED');
  if (receipt.eventId !== event.event_id || receipt.incidentId !== event.incident_id ||
      receipt.deviceId !== event.source.device_id) return reject('RECEIPT_SCOPE_MISMATCH');
  if (!digestPattern.test(digest || '') || receipt.envelopeSha256 !== digest) return reject('RECEIPT_DIGEST_MISMATCH');
  const binding = { contractVersion: 1, receiptId: receipt.receiptId, eventId: receipt.eventId,
    incidentId: receipt.incidentId, deviceId: receipt.deviceId, envelopeSha256: digest };
  if (acceptedStatuses.has(receipt.status)) {
    const time = utcTime(receipt.serverAcceptedAt);
    if (!time) return reject('SERVER_ACCEPTANCE_TIME_REQUIRED');
    return { ok: true, state: 'ACKNOWLEDGED', receipt: { ...binding, status: 'ACCEPTED_STORED', serverAcceptedAt: time } };
  }
  if (receipt.status === 'QUARANTINED' && nonblank(receipt.reason) && receipt.serverAcceptedAt == null) {
    return { ok: true, state: 'QUARANTINED', receipt: { ...binding, status: 'QUARANTINED', reason: receipt.reason } };
  }
  return reject('INVALID_RECEIPT_STATUS');
}

export function receiptTransition(current, validated, updatedAt) {
  if (!current || !validated.ok) return { changed: false, outcome: 'REJECTED' };
  if (current.status !== 'PENDING') {
    const same = current.receipt_contract_version === 1 && current.status === validated.state &&
      canonicalEnvelope(current.server_ack) === canonicalEnvelope(validated.receipt);
    return { changed: false, outcome: same ? 'IDEMPOTENT' : 'TERMINAL_CONFLICT' };
  }
  return { changed: true, outcome: validated.state, next: {
    ...current, status: validated.state, attempts: Number(current.attempts || 0) + 1,
    updated_at: updatedAt, receipt_contract_version: 1, server_ack: validated.receipt,
  } };
}
