import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { canonicalJson } from '../src/engine.mjs';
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
function worker(workerId, requestedRole = 'Implementation Builder', trustRole = 'implementation_builder', organization = 'WaveRadar Research', requestedAt = new Date().toISOString(), workerRoles = []) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const trustStore = { [workerId]: { public_key: publicKey.export({ type: 'spki', format: 'pem' }), role: trustRole, organization, ...(workerRoles.length ? { worker_roles: workerRoles } : {}) } };
  const subject = { algorithm: 'Ed25519', key_id: workerId, worker_id: workerId, requested_role: requestedRole, nonce: randomBytes(32).toString('hex'), requested_at: requestedAt };
  return { workerId, workerRole: requestedRole, workerProof: { ...subject, signature: sign(null, Buffer.from(canonicalJson(subject)), privateKey).toString('base64') }, trustStore };
}
async function tempLedger(t) {
  const root = await mkdtemp(join(tmpdir(), 'waveradar-scheduler-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return join(root, 'agent-ledger.jsonl');
}
const claim = (ledgerPath, w, extra = {}) => claimNextTask({ report: report(), workerId: w.workerId, workerRole: w.workerRole, workerProof: w.workerProof, trustStore: w.trustStore, ledgerPath, ...extra });

describe('durable WaveRadar agent task scheduler', () => {
  it('authenticates trusted workers and serializes concurrent claims', async t => {
    const ledgerPath = await tempLedger(t);
    const [a,b] = [worker('builder-A'),worker('builder-B')];
    const claims = await Promise.all([claim(ledgerPath,a),claim(ledgerPath,b)]);
    assert.equal(claims.filter(x => x.status === 'CLAIMED').length, 1);
    assert.equal(claims.filter(x => x.status === 'NO_ELIGIBLE_TASK').length, 1);
    const ledger = await verifyLedger(ledgerPath);
    assert.equal(ledger.status, 'PASS');
    assert.equal(ledger.records.filter(x => x.record_type === 'AGENT_TASK_CLAIMED').length, 1);
    assert.equal(JSON.stringify(ledger.records).includes(claims.find(x => x.status === 'CLAIMED').lease.token), false);
    assert.equal(ledger.records[0].payload.worker_nonce_sha256.length, 64);
  });

  it('rejects untrusted identities, wrong cryptographic roles, replayed proofs and unsafe scopes', async t => {
    const ledgerPath = await tempLedger(t);
    const unsigned = await claimNextTask({ report: report(), workerId: 'forged', workerRole: 'Implementation Builder', ledgerPath });
    assert.equal(unsigned.reason, 'WORKER_ID_ROLE_PROOF_AND_LEDGER_REQUIRED');
    const wrongTrustRole = worker('reviewer','Implementation Builder','independent_reviewer');
    assert.equal((await claim(ledgerPath,wrongTrustRole)).reason, 'TRUSTED_WORKER_ROLE_PROOF_REQUIRED');
    const good = worker('builder');
    assert.equal((await claim(ledgerPath,good)).status, 'CLAIMED');
    const replay = await claim(ledgerPath,good);
    assert.equal(replay.reason, 'WORKER_PROOF_NONCE_REPLAYED');
    const unsafe = report();
    unsafe.development_queue[0].scope.allowed_paths = ['../../.github/workflows/**'];
    const other = worker('builder-2');
    const refused = await claimNextTask({ report: unsafe, workerId: other.workerId, workerRole: other.workerRole, workerProof: other.workerProof, trustStore: other.trustStore, ledgerPath });
    assert.equal(refused.status, 'NO_ELIGIBLE_TASK');
  });

  it('expires and safely reassigns a lease without accepting stale worker results', async t => {
    const ledgerPath = await tempLedger(t);
    let clock = Date.parse('2026-12-26T12:00:00.000Z');
    const a = worker('builder-A','Implementation Builder','implementation_builder','WaveRadar Research',new Date(clock).toISOString());
    const first = await claim(ledgerPath,a,{now:()=>clock,leaseMs:30_000});
    assert.equal(first.status,'CLAIMED');
    const stale = await recordWorkerProposal({ taskId:first.task.task_id,workerId:a.workerId,leaseId:first.lease.lease_id,leaseToken:first.lease.token,baseCommit,proposalSha256:'b'.repeat(64),ledgerPath,now:()=>clock+30_000 });
    assert.equal(stale.reason,'TASK_LEASE_EXPIRED');
    clock += 30_001;
    const b = worker('builder-B','Implementation Builder','implementation_builder','WaveRadar Research',new Date(clock).toISOString());
    const second = await claim(ledgerPath,b,{now:()=>clock,leaseMs:30_000});
    assert.equal(second.status,'CLAIMED');
    assert.notEqual(second.lease.lease_id,first.lease.lease_id);
    const oldToken = await recordWorkerProposal({ taskId:first.task.task_id,workerId:a.workerId,leaseId:first.lease.lease_id,leaseToken:first.lease.token,baseCommit,proposalSha256:'c'.repeat(64),ledgerPath,now:()=>clock });
    assert.equal(oldToken.reason,'LEASE_IDENTITY_OR_TOKEN_MISMATCH');
  });

  it('records proposals as awaiting independent diff and CI, never as accepted', async t => {
    const ledgerPath = await tempLedger(t);
    const w = worker('builder-A');
    const c = await claim(ledgerPath,w);
    const result = await recordWorkerProposal({ taskId:c.task.task_id,workerId:w.workerId,leaseId:c.lease.lease_id,leaseToken:c.lease.token,baseCommit,proposalSha256:'d'.repeat(64),ledgerPath });
    assert.equal(result.status,'PROPOSAL_RECORDED');
    assert.equal(result.review_status,'AWAITING_AUTHORITATIVE_DIFF_AND_CI');
    assert.equal(result.merge_authorized,false);
    const another = worker('builder-B');
    assert.equal((await claim(ledgerPath,another)).status,'NO_ELIGIBLE_TASK');
    const ledger = await verifyLedger(ledgerPath);
    assert.equal(ledger.status,'PASS');
    assert.equal(ledger.records.at(-1).record_type,'AGENT_TASK_RESULT_RECORDED');
  });

  it('leases specialist tasks only to explicitly authorized specialist worker keys', async t => {
    const ledgerPath = await tempLedger(t);
    const specialistReport = report();
    specialistReport.development_queue[0].assigned_role = 'Contract Engineer';
    const specialist = worker('contract-agent', 'Contract Engineer', 'agent_worker', 'WaveRadar Engineering', new Date().toISOString(), ['contract_engineer']);
    const claimResult = await claimNextTask({
      report: specialistReport,
      workerId: specialist.workerId,
      workerRole: specialist.workerRole,
      workerProof: specialist.workerProof,
      trustStore: specialist.trustStore,
      ledgerPath
    });
    assert.equal(claimResult.status, 'CLAIMED');
    assert.equal(claimResult.task.assigned_role, 'Contract Engineer');

    const unauthorizedLedger = await tempLedger(t);
    const unauthorized = worker('wrong-specialist', 'Contract Engineer', 'agent_worker', 'WaveRadar Engineering', new Date().toISOString(), ['evidence_engineer']);
    const rejected = await claimNextTask({
      report: specialistReport,
      workerId: unauthorized.workerId,
      workerRole: unauthorized.workerRole,
      workerProof: unauthorized.workerProof,
      trustStore: unauthorized.trustStore,
      ledgerPath: unauthorizedLedger
    });
    assert.equal(rejected.status, 'REJECTED');
    assert.equal(rejected.reason, 'TRUSTED_WORKER_ROLE_PROOF_REQUIRED');
  });

  it('allows a worker to release an unused lease for reassignment', async t => {
    const ledgerPath = await tempLedger(t);
    const a = worker('builder-A');
    const c = await claim(ledgerPath,a);
    const released = await releaseTaskClaim({ taskId:c.task.task_id,workerId:a.workerId,leaseId:c.lease.lease_id,leaseToken:c.lease.token,ledgerPath });
    assert.equal(released.status,'RELEASED');
    const b = worker('builder-B');
    const next = await claim(ledgerPath,b);
    assert.equal(next.status,'CLAIMED');
    assert.notEqual(next.lease.lease_id,c.lease.lease_id);
  });
});
