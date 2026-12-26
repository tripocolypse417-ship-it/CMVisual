import { createHash } from 'node:crypto';
import { open, readFile, mkdir, unlink } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const GENESIS = '0'.repeat(64);
function isRfc3339(value) {
  if (typeof value !== 'string') return false;
  const m = /^(\\d{4})-(\\d{2})-(\\d{2})T(\\d{2}):(\\d{2}):(\\d{2})(?:\\.\\d{1,9})?(Z|([+-])(\\d{2}):(\\d{2}))$/.exec(value);
  if (!m) return false;
  const [, ys, mos, ds, hs, mis, ss, zone, , oh, om] = m;
  const [y, mo, d, h, mi, s] = [ys, mos, ds, hs, mis, ss].map(Number);
  if (mo < 1 || mo > 12 || h > 23 || mi > 59 || s > 59 || (zone !== 'Z' && (Number(oh) > 23 || Number(om) > 59))) return false;
  const date = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d && Number.isFinite(Date.parse(value));
}
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
const canonicalJson = value => JSON.stringify(canonical(value));
const hash = value => createHash('sha256').update(canonicalJson(value), 'utf8').digest('hex');

/** Hash-chain verification detects accidental or unsophisticated edits; it is not a digital signature or WORM storage. */
export async function verifyLedger(filePath) {
  try {
    const raw = await readFile(resolve(filePath), 'utf8');
    if (!raw.length) return { status: 'PASS', records: [], head_hash: GENESIS };
    const lines = raw.split('\n');
    if (lines.at(-1) === '') lines.pop();
    const records = [];
    let previous = GENESIS;
    for (let index = 0; index < lines.length; index += 1) {
      if (!lines[index].trim()) return { status: 'FAIL', reason: 'EMPTY_LEDGER_LINE', line: index + 1 };
      let record;
      try { record = JSON.parse(lines[index]); } catch { return { status: 'FAIL', reason: 'LEDGER_JSON_INVALID', line: index + 1 }; }
      const { record_hash, ...subject } = record;
      if (record.sequence !== index + 1) return { status: 'FAIL', reason: 'LEDGER_SEQUENCE_MISMATCH', line: index + 1 };
      if (record.previous_hash !== previous) return { status: 'FAIL', reason: 'LEDGER_CHAIN_MISMATCH', line: index + 1 };
      if (hash(subject) !== record_hash) return { status: 'FAIL', reason: 'LEDGER_RECORD_HASH_MISMATCH', line: index + 1 };
      previous = record_hash;
      records.push(record);
    }
    return { status: 'PASS', records, head_hash: previous };
  } catch (error) {
    return { status: 'BLOCKED', reason: error.code === 'ENOENT' ? 'LEDGER_NOT_FOUND' : 'LEDGER_READ_FAILED' };
  }
}

export async function appendLedgerRecord(filePath, recordType, payload, recordedAt = new Date().toISOString()) {
  if (!/^[A-Z][A-Z0-9_]{2,63}$/.test(recordType)) throw new Error('LEDGER_RECORD_TYPE_INVALID');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('LEDGER_PAYLOAD_INVALID');
  if (!isRfc3339(recordedAt)) throw new Error('LEDGER_TIMESTAMP_INVALID');
  const target = resolve(filePath);
  await mkdir(dirname(target), { recursive: true });
  const lockPath = target + '.lock';
  let lock;
  try { lock = await open(lockPath, 'wx'); }
  catch { throw new Error('LEDGER_LOCKED_OR_STALE_LOCK'); }
  try {
    const current = await verifyLedger(target);
    if (current.status !== 'PASS' && current.reason !== 'LEDGER_NOT_FOUND') throw new Error('LEDGER_PRECHECK_FAILED:' + current.reason);
    const records = current.records ?? [], headHash = current.head_hash ?? GENESIS;
    const subject = { sequence: records.length + 1, previous_hash: headHash, record_type: recordType, recorded_at: recordedAt, payload };
    const record = { ...subject, record_hash: hash(subject) };
    const handle = await open(target, 'a');
    try { await handle.writeFile(JSON.stringify(record) + '\n', 'utf8'); await handle.sync(); }
    finally { await handle.close(); }
    return record;
  } finally {
    await lock?.close();
    await unlink(lockPath).catch(() => {});
  }
}
