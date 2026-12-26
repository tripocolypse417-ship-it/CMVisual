import { readFile, writeFile, open } from 'node:fs/promises';
import { resolve } from 'node:path';
import { claimNextTask, recordWorkerProposal, releaseTaskClaim } from './scheduler.mjs';

const [command, ...args] = process.argv.slice(2);
async function json(path) { return JSON.parse(await readFile(resolve(path), 'utf8')); }
async function output(value, path) {
  const data = JSON.stringify(value, null, 2) + '\n';
  if (!path) { process.stdout.write(data); return; }
  const handle = await open(resolve(path), 'wx', 0o600);
  try { await handle.writeFile(data, 'utf8'); await handle.sync(); } finally { await handle.close(); }
}
let result;
if (command === 'claim') {
  const [reportPath, workerId, workerRole, ledgerPath, leaseMsRaw, outputPath, proofPath, trustPath] = args;
  if (!reportPath || !workerId || !workerRole || !ledgerPath || !proofPath || !trustPath) throw new Error('USAGE: claim <report.json> <worker-id> <worker-role> <ledger.jsonl> <lease-ms> <claim-output.json> <signed-worker-proof.json> <trust-store.json>');
  result = await claimNextTask({ report: await json(reportPath), workerId, workerRole, ledgerPath, workerProof: await json(proofPath), trustStore: await json(trustPath), ...(leaseMsRaw ? { leaseMs: Number(leaseMsRaw) } : {}) });
  await output(result, outputPath);
  if (result.status !== 'CLAIMED') process.exitCode = 3;
} else if (command === 'proposal') {
  const [claimPath, proposalSha256, ledgerPath] = args;
  if (!claimPath || !proposalSha256 || !ledgerPath) throw new Error('USAGE: proposal <claim.json> <proposal-sha256> <ledger.jsonl>');
  const claim = await json(claimPath);
  result = await recordWorkerProposal({ taskId: claim.task.task_id, workerId: claim.lease.worker_id ?? claim.worker_id, leaseId: claim.lease.lease_id, leaseToken: claim.lease.token, baseCommit: claim.task.scope.base_commit, proposalSha256, ledgerPath });
  await output(result);
  if (result.status !== 'PROPOSAL_RECORDED') process.exitCode = 3;
} else if (command === 'release') {
  const [claimPath, ledgerPath] = args;
  if (!claimPath || !ledgerPath) throw new Error('USAGE: release <claim.json> <ledger.jsonl>');
  const claim = await json(claimPath);
  result = await releaseTaskClaim({ taskId: claim.task.task_id, workerId: claim.worker_id, leaseId: claim.lease.lease_id, leaseToken: claim.lease.token, ledgerPath });
  await output(result);
  if (result.status !== 'RELEASED') process.exitCode = 3;
} else {
  throw new Error('COMMAND_REQUIRED: claim | proposal | release');
}
