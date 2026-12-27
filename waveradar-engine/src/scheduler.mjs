import { trustedWorkerCanPerform } from './agent-identity.mjs';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { open, unlink } from 'node:fs/promises';
import { verifyLedger, appendLedgerRecord } from './ledger.mjs';
import { verifyAttestation } from './engine.mjs';

const sha256 = value => createHash('sha256').update(value, 'utf8').digest('hex');
const REQUIRED_FORBIDDEN = ['MERGE','DEPLOY','SUBMIT','PURCHASE','DELETE_SOURCE_EVIDENCE','PROMOTE_EVIDENCE','CONTROL_PHYSICAL_EQUIPMENT'];

async function withSchedulerLock(ledgerPath, operation) {
  const lockPath = ledgerPath + '.scheduler.lock';
  let handle;
  for (let attempt = 0; attempt < 250; attempt += 1) {
    try { handle = await open(lockPath, 'wx', 0o600); break; }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  }
  if (!handle) throw new Error('SCHEDULER_BUSY_OR_STALE_LOCK');
  try { return await operation(); }
  finally {
    await handle?.close();
    await unlink(lockPath).catch(() => {});
  }
}

async function readState(ledgerPath) {
  const result = await verifyLedger(ledgerPath);
  if (result.status === 'BLOCKED' && result.reason === 'LEDGER_NOT_FOUND') return [];
  if (result.status !== 'PASS') throw new Error('SCHEDULER_LEDGER_' + result.status + ':' + result.reason);
  return result.records;
}

function latestTaskEvents(records) {
  const latest = new Map();
  for (const record of records) {
    const id = record.payload?.task_id;
    if (id && ['AGENT_TASK_CLAIMED','AGENT_TASK_RELEASED','AGENT_TASK_RESULT_RECORDED'].includes(record.record_type)) latest.set(id, record);
  }
  return latest;
}

function validTask(task) {
  return task && task.status === 'READY_FOR_AGENT' &&
    typeof task.task_id === 'string' && task.task_id.length > 0 &&
    /^[a-f0-9]{40}$/i.test(task.scope?.base_commit ?? '') &&
    Array.isArray(task.scope?.allowed_paths) && task.scope.allowed_paths.length > 0 &&
    task.scope.allowed_paths.every(path => typeof path === 'string' && path.trim().length > 0 && !path.startsWith('/') && !path.includes('\\') && !path.split('/').includes('..')) &&
    Array.isArray(task.forbidden_actions) && REQUIRED_FORBIDDEN.every(x => task.forbidden_actions.includes(x)) &&
    typeof task.assigned_role === 'string' && task.assigned_role.length > 0;
}

/** Atomically leases one eligible task. The raw lease token is returned once and never written to the ledger. */
export async function claimNextTask({ report, workerId, workerRole, workerProof, trustStore = {}, ledgerPath, now = Date.now, leaseMs = 15 * 60 * 1000 }) {
  if (!report || report.operational_eligible !== false || !Array.isArray(report.development_queue)) return { status: 'BLOCKED', reason: 'PROJECT_REPORT_INVALID' };
  if (!workerId || !workerRole || !workerProof || !ledgerPath) return { status: 'BLOCKED', reason: 'WORKER_ID_ROLE_PROOF_AND_LEDGER_REQUIRED' };
  if (workerProof.key_id !== workerId || typeof workerProof.nonce !== 'string' || workerProof.nonce.length < 24 || workerProof.nonce.length > 256 || !Number.isFinite(Date.parse(workerProof.requested_at))) return { status: 'REJECTED', reason: 'WORKER_PROOF_FIELDS_INVALID' };
  if (!Number.isSafeInteger(leaseMs) || leaseMs < 30_000 || leaseMs > 60 * 60 * 1000) return { status: 'BLOCKED', reason: 'LEASE_DURATION_OUT_OF_RANGE' };
  return withSchedulerLock(ledgerPath, async () => {
    const records = await readState(ledgerPath);
    const latest = latestTaskEvents(records);
    const timestamp = now();
    const requestedAt = Date.parse(workerProof.requested_at);
    if (Math.abs(timestamp - requestedAt) > 5 * 60 * 1000) return { status: 'REJECTED', reason: 'WORKER_PROOF_EXPIRED' };
    const proofSubject = { worker_id: workerId, requested_role: workerRole, nonce: workerProof.nonce, requested_at: workerProof.requested_at };
    const proofCheck = verifyAttestation(workerProof, trustStore, proofSubject);
    if (proofCheck.status !== 'PASS' || !trustedWorkerCanPerform(proofCheck.identity, workerRole) || !proofCheck.identity?.organization) return { status: 'REJECTED', reason: 'TRUSTED_WORKER_ROLE_PROOF_REQUIRED' };
    const nonceHash = sha256(workerProof.nonce);
    if (records.some(record => record.payload?.worker_nonce_sha256 === nonceHash)) return { status: 'REJECTED', reason: 'WORKER_PROOF_NONCE_REPLAYED' };
    for (const task of report.development_queue) {
      if (!validTask(task) || task.assigned_role !== workerRole) continue;
      const prior = latest.get(task.task_id);
      if (prior?.record_type === 'AGENT_TASK_RESULT_RECORDED') continue;
      if (prior?.record_type === 'AGENT_TASK_CLAIMED' && Date.parse(prior.payload.expires_at) > timestamp) continue;
      const token = randomBytes(32).toString('base64url');
      const leaseId = randomUUID();
      const expiresAt = new Date(timestamp + leaseMs).toISOString();
      const taskDigest = sha256(JSON.stringify(task));
      await appendLedgerRecord(ledgerPath, 'AGENT_TASK_CLAIMED', {
        task_id: task.task_id, worker_id: workerId, worker_role: workerRole,
        lease_id: leaseId, token_sha256: sha256(token), worker_nonce_sha256: nonceHash, expires_at: expiresAt,
        base_commit: task.scope.base_commit, task_sha256: taskDigest
      }, new Date(timestamp).toISOString());
      return {
        status: 'CLAIMED',
        worker_id: workerId,
        worker_role: workerRole,
        task: structuredClone(task),
        lease: { lease_id: leaseId, token, expires_at: expiresAt, lease_ms: leaseMs },
        policy: { merge_authorized: false, deploy_authorized: false, evidence_promotion_authorized: false }
      };
    }
    return { status: 'NO_ELIGIBLE_TASK', reason: 'NO_UNCLAIMED_TASK_FOR_WORKER_ROLE' };
  });
}

/** Records receipt of a worker proposal; it does not accept, merge, deploy or promote it. */
export async function recordWorkerProposal({ taskId, workerId, leaseId, leaseToken, baseCommit, proposalSha256, ledgerPath, now = Date.now }) {
  if (!taskId || !workerId || !leaseId || !leaseToken || !ledgerPath || !/^[a-f0-9]{40}$/i.test(baseCommit ?? '') || !/^[a-f0-9]{64}$/i.test(proposalSha256 ?? '')) return { status: 'BLOCKED', reason: 'PROPOSAL_RECEIPT_FIELDS_INVALID' };
  return withSchedulerLock(ledgerPath, async () => {
    const records = await readState(ledgerPath);
    const latest = latestTaskEvents(records).get(taskId);
    if (!latest || latest.record_type !== 'AGENT_TASK_CLAIMED') return { status: 'REJECTED', reason: 'NO_ACTIVE_TASK_LEASE' };
    const p = latest.payload;
    if (p.worker_id !== workerId || p.lease_id !== leaseId || p.token_sha256 !== sha256(leaseToken)) return { status: 'REJECTED', reason: 'LEASE_IDENTITY_OR_TOKEN_MISMATCH' };
    if (Date.parse(p.expires_at) <= now()) return { status: 'REJECTED', reason: 'TASK_LEASE_EXPIRED' };
    if (p.base_commit !== baseCommit) return { status: 'REJECTED', reason: 'PROPOSAL_BASE_COMMIT_MISMATCH' };
    await appendLedgerRecord(ledgerPath, 'AGENT_TASK_RESULT_RECORDED', {
      task_id: taskId, worker_id: workerId, lease_id: leaseId,
      base_commit: baseCommit, proposal_sha256: proposalSha256,
      review_status: 'AWAITING_AUTHORITATIVE_DIFF_AND_CI',
      merge_authorized: false, deploy_authorized: false, evidence_promotion_authorized: false
    }, new Date(now()).toISOString());
    return { status: 'PROPOSAL_RECORDED', review_status: 'AWAITING_AUTHORITATIVE_DIFF_AND_CI', merge_authorized: false, deploy_authorized: false, evidence_promotion_authorized: false };
  });
}

/** Releases an unused lease; the task can then be claimed by another matching worker. */
export async function releaseTaskClaim({ taskId, workerId, leaseId, leaseToken, ledgerPath, now = Date.now }) {
  if (!taskId || !workerId || !leaseId || !leaseToken || !ledgerPath) return { status: 'BLOCKED', reason: 'LEASE_RELEASE_FIELDS_INVALID' };
  return withSchedulerLock(ledgerPath, async () => {
    const records = await readState(ledgerPath);
    const latest = latestTaskEvents(records).get(taskId);
    if (!latest || latest.record_type !== 'AGENT_TASK_CLAIMED') return { status: 'REJECTED', reason: 'NO_ACTIVE_TASK_LEASE' };
    const p = latest.payload;
    if (p.worker_id !== workerId || p.lease_id !== leaseId || p.token_sha256 !== sha256(leaseToken)) return { status: 'REJECTED', reason: 'LEASE_IDENTITY_OR_TOKEN_MISMATCH' };
    await appendLedgerRecord(ledgerPath, 'AGENT_TASK_RELEASED', { task_id: taskId, worker_id: workerId, lease_id: leaseId, released_at: new Date(now()).toISOString() }, new Date(now()).toISOString());
    return { status: 'RELEASED' };
  });
}
