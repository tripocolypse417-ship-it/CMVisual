import { verifyArtifact, verifyAttestation } from './engine.mjs';

function globMatch(path, pattern) {
  if (typeof path !== 'string' || path.startsWith('/') || path.split('/').includes('..')) return false;
  const escaped = pattern.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '§§').replace(/\*/g, '[^/]*').replace(/§§/g, '.*');
  return new RegExp('^' + escaped + '$').test(path);
}

/** Validate an agent's proposed patch/test package; never executes agent-supplied code. */
export async function validateAgentResult({ task, result, artifactRoot = '.', trustStore = {} }) {
  const errors = [], blockers = [];
  if (!task || !result || result.task_id !== task.task_id) errors.push('TASK_ID_MISMATCH');
  if (task?.status !== 'READY_FOR_AGENT') blockers.push('TASK_NOT_DISPATCHABLE');
  if (result?.worker_role !== task?.assigned_role) errors.push('WORKER_ROLE_MISMATCH');
  if (!result?.worker_id || !/^[a-f0-9]{40}$/i.test(result?.base_commit ?? '') || !/^[a-f0-9]{40}$/i.test(result?.head_commit ?? '')) errors.push('WORKER_ID_OR_COMMIT_MISSING_OR_INVALID');
  if (result?.base_commit !== task?.scope?.base_commit) errors.push('BASE_COMMIT_MISMATCH');
  const { attestation: workerAttestation, ...workerSubject } = result ?? {};
  if (workerAttestation?.key_id !== result?.worker_id) errors.push('WORKER_IDENTITY_KEY_MISMATCH');
  const workerCheck = verifyAttestation(workerAttestation, trustStore, workerSubject);
  if (workerCheck.status === 'FAIL') errors.push(workerCheck.reason);
  else if (workerCheck.status !== 'PASS') blockers.push(workerCheck.reason);
  else if (workerCheck.identity?.role !== 'implementation_builder' || !workerCheck.identity?.organization) blockers.push('WORKER_ROLE_TRUST_ANCHOR_REQUIRED');
  const allowed = task?.scope?.allowed_paths ?? [];
  if (!allowed.length) blockers.push('TASK_SCOPE_NOT_CONFIGURED');
  if (!Array.isArray(result?.changed_files) || !result.changed_files.length) errors.push('CHANGED_FILES_MISSING');
  else for (const file of result.changed_files) if (!allowed.some(pattern => globMatch(file, pattern))) errors.push('CHANGED_FILE_OUTSIDE_SCOPE:' + file);
  const forbidden = new Set(task?.forbidden_actions ?? []);
  for (const action of result?.performed_actions ?? []) if (forbidden.has(action)) errors.push('FORBIDDEN_ACTION_REPORTED:' + action);
  if (!Array.isArray(result?.test_runs) || !result.test_runs.length) blockers.push('TEST_RUN_EVIDENCE_MISSING');
  else {
    let validTest = false;
    for (const run of result.test_runs) {
      if (run.commit !== result.head_commit) { errors.push('TEST_COMMIT_MISMATCH'); continue; }
      if (run.status !== 'PASS' || run.exit_code !== 0) { errors.push('AGENT_TEST_FAILED'); continue; }
      const artifact = await verifyArtifact(artifactRoot, run.artifact ?? {});
      if (artifact.status !== 'PASS') { (artifact.status === 'FAIL' ? errors : blockers).push(artifact.reason); continue; }
      const { attestation, ...subject } = run;
      const attested = verifyAttestation(attestation, trustStore, subject);
      if (attested.status === 'PASS' && attested.identity?.role === 'ci_attestor') validTest = true;
      else if (attested.status === 'FAIL') errors.push(attested.reason);
      else blockers.push(attested.status === 'PASS' ? 'CI_ATTESTOR_TRUST_ANCHOR_REQUIRED' : attested.reason);
    }
    if (!validTest && !errors.length && !blockers.includes('TEST_RUN_EVIDENCE_MISSING')) blockers.push('NO_TRUSTED_TEST_RUN');
  }
  return { status: errors.length ? 'FAIL' : blockers.length ? 'BLOCKED' : 'PASS', errors, blockers, accepted_for_review: errors.length === 0 && blockers.length === 0, merge_authorized: false, deploy_authorized: false, evidence_promotion_authorized: false };
}
