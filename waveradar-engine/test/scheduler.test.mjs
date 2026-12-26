import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { claimNextTask, recordWorkerProposal, releaseTaskClaim } from '../src/scheduler.mjs';
import { verifyLedger } from '../src/ledger.mjs';

const baseCommit = 'a'.repeat(40);
const report = () => ({
  operational_eligible: false,
  development_queue: [{
    task_id: 'evidence_ingestion.event_contract',
    status: 'READY_FOR_AGENT',
    assigned_role: 'Implementation Builder',
    scope: { base_commit: baseCommit, allowed_paths: ['schemas/**'] },
    forbidden_actions: ['MERGE','DEPLOY','SUBMIT','PURCHASE','DELETE_SOURCE_EVIDENCE','PROMOTE_EVIDENCE','CONTROL_PHYSICAL_EQUIPMENT']
  }]
});
async function tempLedger(t) {
  const root = await mkdtemp(join(tmpdir(), 'waveradar-scheduler-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return join(root, 'agent-ledger.jsonl');
}

describe('durable WaveRadar agent task scheduler', () => {
  it('serializes concurrent workers so one task receives one active lease', async t => {
    const ledgerPath = await tempLedger(t);
    const claims = await Promise.all([
      claimNextTask({ report: report(), workerId: 'builder-A', workerRole: 'Implementation Builder', ledgerPath }),
      claimNextTask({ report: report(), workerId: 'builder-B', workerRole: 'Implementation Builder', ledgerPath })
    ]);
    assert.equal(claims.filter(x => x.status === 'CLAIMED').length, 1);
    assert.equal(claims.filter(x => x.status === 'NO_ELIGIBLE_TASK').length, 1);
    const ledger = await verifyLedger(ledgerPath);
    assert.equal(ledger.status, 'PASS');
    assert.equal(ledger.records.filter(x => x.record_type === 'AGENT_TASK_CLAIMED').length, 1);
    assert.equal(JSON.stringify(ledger.records).includes(claims.find(x => x.status === 'CLAIMED').lease.token), false);
  });

  it('rejects wrong-role workers and incomplete safety contracts', async t => {
    const ledgerPath = await tempLedger(t);
    const wrongRole = await claimNextTask({ report: report(), workerId: 'reviewer', workerRole: 'Independent Reviewer', ledgerPath });
    assert.equal(wrongRole.status, 'NO_ELIGIBLE_TASK');
    const unsafe = report();
    unsafe.development_queue[0].forbidden_actions = ['MERGE'];
    const refused = await claimNextTask({ report: unsafe, workerId: 'builder', workerRole: 'Implementation Builder', ledgerPath });
    assert.equal(refused.status, 'NO_ELIGIBLE_TASK');
    const traversal = report();
    traversal.development_queue[0].scope.allowed_paths = ['../../.github/workflows/**'];
    const unsafeScope = await claimNextTask({ report: traversal, workerId: 'builder', workerRole: 'Implementation Builder', ledgerPath });
    assert.equal(unsafeScope.status, 'NO_ELIGIBLE_TASK');
  });

  it('expires and safely reassigns a lease without accepting stale worker results', async t => {
    const ledgerPath = await tempLedger(t);
    let clock = Date.parse('2026-12-26T12:00:00.000Z');
    const first = await claimNextTask({ report: report(), workerId: 'builder-A', workerRole: 'Implementation Builder', ledgerPath, now: () => clock, leaseMs: 30_000 });
    assert.equal(first.status, 'CLAIMED');
    const stale = await recordWorkerProposal({ taskId: first.task.task_id, workerId: 'builder-A', leaseId: first.lease.lease_id, leaseToken: first.lease.token, baseCommit, proposalSha256: 'b'.repeat(64), ledgerPath, now: () => clock + 30_000 });
    assert.equal(stale.reason, 'TASK_LEASE_EXPIRED');
    clock += 30_001;
    const second = await claimNextTask({ report: report(), workerId: 'builder-B', workerRole: 'Implementation Builder', ledgerPath, now: () => clock, leaseMs: 30_000 });
    assert.equal(second.status, 'CLAIMED');
    assert.equal(second.lease.lease_id === first.lease.lease_id, false);
    const oldToken = await recordWorkerProposal({ taskId: first.task.task_id, workerId: 'builder-A', leaseId: first.lease.lease_id, leaseToken: first.lease.token, baseCommit, proposalSha256: 'c'.repeat(64), ledgerPath, now: () => clock });
    assert.equal(oldToken.reason, 'LEASE_IDENTITY_OR_TOKEN_MISMATCH');
  });

  it('records a proposal as awaiting independent diff and CI, never as accepted', async t => {
    const ledgerPath = await tempLedger(t);
    const claim = await claimNextTask({ report: report(), workerId: 'builder-A', workerRole: 'Implementation Builder', ledgerPath });
    const result = await recordWorkerProposal({ taskId: claim.task.task_id, workerId: 'builder-A', leaseId: claim.lease.lease_id, leaseToken: claim.lease.token, baseCommit, proposalSha256: 'd'.repeat(64), ledgerPath });
    assert.equal(result.status, 'PROPOSAL_RECORDED');
    assert.equal(result.review_status, 'AWAITING_AUTHORITATIVE_DIFF_AND_CI');
    assert.equal(result.merge_authorized, false);
    const another = await claimNextTask({ report: report(), workerId: 'builder-B', workerRole: 'Implementation Builder', ledgerPath });
    assert.equal(another.status, 'NO_ELIGIBLE_TASK');
    const ledger = await verifyLedger(ledgerPath);
    assert.equal(ledger.status, 'PASS');
    assert.equal(ledger.records.at(-1).record_type, 'AGENT_TASK_RESULT_RECORDED');
  });

  it('allows a worker to release an unused lease for reassignment', async t => {
    const ledgerPath = await tempLedger(t);
    const claim = await claimNextTask({ report: report(), workerId: 'builder-A', workerRole: 'Implementation Builder', ledgerPath });
    const released = await releaseTaskClaim({ taskId: claim.task.task_id, workerId: 'builder-A', leaseId: claim.lease.lease_id, leaseToken: claim.lease.token, ledgerPath });
    assert.equal(released.status, 'RELEASED');
    const next = await claimNextTask({ report: report(), workerId: 'builder-B', workerRole: 'Implementation Builder', ledgerPath });
    assert.equal(next.status, 'CLAIMED');
    assert.equal(next.lease.lease_id === claim.lease.lease_id, false);
  });
});
