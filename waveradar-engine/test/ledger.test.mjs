import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { appendLedgerRecord, verifyLedger } from '../src/ledger.mjs';

describe('WaveRadar append-only evidence ledger', () => {
  it('creates a hash chain and verifies sequential records', async t => {
    const root = await mkdtemp(join(tmpdir(), 'waveradar-ledger-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const path = join(root, 'evidence', 'events.jsonl');
    const first = await appendLedgerRecord(path, 'EVIDENCE_REGISTERED', { evidence_id: 'e1', evidence_class: 'SIMULATED' }, '2026-12-26T12:00:00Z');
    const second = await appendLedgerRecord(path, 'TEST_RUN_RECORDED', { run_id: 'r1', status: 'PASS' }, '2026-12-26T12:01:00Z');
    assert.equal(first.sequence, 1);
    assert.equal(second.sequence, 2);
    assert.equal(second.previous_hash, first.record_hash);
    const result = await verifyLedger(path);
    assert.equal(result.status, 'PASS');
    assert.equal(result.records.length, 2);
    assert.equal(result.head_hash, second.record_hash);
  });
  it('detects record tampering and chain reordering', async t => {
    const root = await mkdtemp(join(tmpdir(), 'waveradar-ledger-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const path = join(root, 'events.jsonl');
    await appendLedgerRecord(path, 'EVIDENCE_REGISTERED', { evidence_id: 'e1' }, '2026-12-26T12:00:00Z');
    await appendLedgerRecord(path, 'TEST_RUN_RECORDED', { run_id: 'r1' }, '2026-12-26T12:01:00Z');
    const raw = await readFile(path, 'utf8'), lines = raw.trim().split('\n');
    const first = JSON.parse(lines[0]); first.payload.evidence_id = 'tampered';
    await writeFile(path, [JSON.stringify(first), lines[1]].join('\n') + '\n');
    assert.equal((await verifyLedger(path)).reason, 'LEDGER_RECORD_HASH_MISMATCH');
    await writeFile(path, [lines[1], lines[0]].join('\n') + '\n');
    assert.equal((await verifyLedger(path)).reason, 'LEDGER_SEQUENCE_MISMATCH');
  });
  it('rejects timestamps without an explicit timezone or with impossible dates', async t => {
    const root = await mkdtemp(join(tmpdir(), 'waveradar-ledger-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const path = join(root, 'events.jsonl');
    await assert.rejects(() => appendLedgerRecord(path, 'EVIDENCE_REGISTERED', { evidence_id: 'e1' }, '2026-12-26T12:00:00'), /LEDGER_TIMESTAMP_INVALID/);
    await assert.rejects(() => appendLedgerRecord(path, 'EVIDENCE_REGISTERED', { evidence_id: 'e1' }, '2026-02-30T12:00:00Z'), /LEDGER_TIMESTAMP_INVALID/);
  });
  it('fails closed when a concurrent writer lock exists', async t => {
    const root = await mkdtemp(join(tmpdir(), 'waveradar-ledger-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const path = join(root, 'events.jsonl');
    await writeFile(path + '.lock', 'locked');
    await assert.rejects(() => appendLedgerRecord(path, 'EVIDENCE_REGISTERED', { evidence_id: 'e1' }), /LEDGER_LOCKED_OR_STALE_LOCK/);
  });
});
