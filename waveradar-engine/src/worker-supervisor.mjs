import { execFile as execFileCallback } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildAgentDispatchPacket } from './dispatch.mjs';
import { callLocalModel } from './local-inference.mjs';

const execFile = promisify(execFileCallback);
const MAX_PATCH_BYTES = 512_000;
const MAX_WORKERS = 4;
const DENIED_PATHS = [
  /^\.git(?:\/|$)/i,
  /^\.github(?:\/|$)/i,
  /(^|\/)package(?:-lock)?\.json$/i,
  /(^|\/)npm-shrinkwrap\.json$/i,
  /(^|\/)\.env(?:\.|$)/i,
  /(^|\/)secrets?(?:\/|$)/i,
  /(^|\/)credentials?(?:\/|$)/i,
  /(^|\/)base44(?:\/|$)/i,
  /(^|\/)android\/app\/build(?:\/|$)/i
];

function globToRegExp(pattern) {
  const escaped = pattern.replace(/[.+?^{}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '§§').replace(/\*/g, '[^/]*').replace(/§§/g, '.*');
  return new RegExp('^' + escaped + '$');
}

export function validateWorkerPatch(diff, allowedPaths) {
  if (typeof diff !== 'string' || !diff.trim()) return { status: 'REJECTED', reason: 'PATCH_EMPTY' };
  if (Buffer.byteLength(diff, 'utf8') > MAX_PATCH_BYTES) return { status: 'REJECTED', reason: 'PATCH_TOO_LARGE' };
  if (!Array.isArray(allowedPaths) || !allowedPaths.length || allowedPaths.some(p => typeof p !== 'string' || !p.trim())) {
    return { status: 'REJECTED', reason: 'TASK_PATH_SCOPE_INVALID' };
  }
  if (/^GIT binary patch/m.test(diff) || /^Binary files /m.test(diff) || /^rename (from|to) /m.test(diff) || /^new file mode 120000$/m.test(diff)) {
    return { status: 'REJECTED', reason: 'PATCH_BINARY_RENAME_OR_SYMLINK_FORBIDDEN' };
  }
  const paths = [];
  for (const line of diff.split(/\r?\n/)) {
    if (!line.startsWith('+++ b/')) continue;
    const path = line.slice(6);
    if (!path || path.startsWith('/') || path.includes('\\') || path.split('/').some(part => part === '..' || part === '.')) {
      return { status: 'REJECTED', reason: 'PATCH_PATH_INVALID' };
    }
    if (DENIED_PATHS.some(pattern => pattern.test(path))) return { status: 'REJECTED', reason: 'PATCH_PATH_DENIED:' + path };
    if (!allowedPaths.some(pattern => globToRegExp(pattern).test(path))) return { status: 'REJECTED', reason: 'PATCH_PATH_OUTSIDE_TASK_SCOPE:' + path };
    paths.push(path);
  }
  if (!paths.length) return { status: 'REJECTED', reason: 'PATCH_HAS_NO_FILE_CHANGES' };
  if (new Set(paths).size !== paths.length) return { status: 'REJECTED', reason: 'PATCH_DUPLICATE_FILE_HEADER' };
  return { status: 'PASS', changed_paths: paths };
}

async function git(cwd, args, timeout = 30_000) {
  return execFile('git', args, { cwd, timeout, maxBuffer: 2 * 1024 * 1024, windowsHide: true });
}

async function createIsolatedWorktree({ repositoryPath, baseCommit, taskId }) {
  if (!/^[a-f0-9]{40}$/i.test(baseCommit ?? '')) throw new Error('BASE_COMMIT_INVALID');
  const root = resolve(repositoryPath);
  const gitRoot = (await git(root, ['rev-parse', '--show-toplevel'])).stdout.trim();
  if (resolve(gitRoot) !== root) throw new Error('REPOSITORY_PATH_MUST_BE_GIT_ROOT');
  const branch = (await git(root, ['branch', '--show-current'])).stdout.trim();
  if (['main', 'master'].includes(branch)) throw new Error('SUPERVISOR_MUST_RUN_FROM_NONPROTECTED_WORK_BRANCH');
  const worktreePath = await mkdtemp(join(tmpdir(), 'waveradar-worker-'));
  await git(root, ['worktree', 'add', '--detach', worktreePath, baseCommit]);
  const status = (await git(worktreePath, ['status', '--porcelain'])).stdout.trim();
  if (status) throw new Error('NEW_WORKTREE_NOT_CLEAN');
  return { root, worktreePath, taskId };
}

/**
 * Executes one specialist coding cycle in a detached Git worktree.
 * The model can only propose a unified diff. The supervisor applies it after
 * path-scope checks, then runs a fixed, non-model-controlled test allowlist.
 * It never commits, pushes, merges, deploys, or modifies the caller's worktree.
 */
export async function runCodingWorker({
  repositoryPath, report, taskId, promptsMarkdown, baseUrl, model,
  runChecks = true, timeoutMs = 120_000
}) {
  const built = buildAgentDispatchPacket({ report, taskId, promptsMarkdown });
  if (built.status !== 'READY_TO_DISPATCH') return { status: 'BLOCKED', reason: built.reason, files_changed: false };
  const task = built.packet.task;
  const isolated = await createIsolatedWorktree({
    repositoryPath, baseCommit: built.packet.base_commit, taskId
  });
  try {
    const system = [
      built.packet.shared_instructions,
      built.packet.role_instructions,
      'You are a WaveRadar software implementation worker. Return ONLY a unified git diff.',
      'Do not include Markdown fences, explanations, shell commands, scripts to run, or claims about tests.',
      'Change only files permitted by the task scope. Do not edit dependencies, lockfiles, workflows, credentials, or secrets.',
      'Do not add destructive operations, network exfiltration, credential access, install hooks, or background persistence.',
      'The supervisor will reject out-of-scope files and will apply your patch only in a detached worktree.',
      'No commit, push, merge, deployment, submission, purchase, evidence deletion, evidence promotion, or equipment control is authorized.'
    ].join('\n\n');
    const user = JSON.stringify({
      task_id: task.task_id,
      role: built.packet.assigned_role,
      base_commit: built.packet.base_commit,
      allowed_paths: task.scope.allowed_paths,
      acceptance_criteria: task.acceptance_criteria,
      task,
      output_contract: 'Unified diff only. If safe implementation is not possible, return an empty response.'
    });
    const inference = await callLocalModel({
      baseUrl, model, timeoutMs,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }]
    });
    const diff = inference.content.trim();
    const validation = validateWorkerPatch(diff, task.scope.allowed_paths);
    if (validation.status !== 'PASS') return {
      status: 'REJECTED', reason: validation.reason, task_id: taskId,
      base_commit: built.packet.base_commit, worktree_path: isolated.worktreePath,
      files_changed: false, tests_executed: false, merge_authorized: false
    };
    const patchPath = join(isolated.worktreePath, '.waveradar-worker.patch');
    await writeFile(patchPath, diff, { flag: 'wx', mode: 0o600 });
    await git(isolated.worktreePath, ['apply', '--check', patchPath]);
    await git(isolated.worktreePath, ['apply', patchPath]);
    const changed = (await git(isolated.worktreePath, ['diff', '--name-only'])).stdout.trim().split(/\r?\n/).filter(Boolean);
    if (changed.length !== validation.changed_paths.length || changed.some(path => !validation.changed_paths.includes(path))) {
      return { status: 'REJECTED', reason: 'APPLIED_DIFF_PATH_SET_MISMATCH', worktree_path: isolated.worktreePath, files_changed: true, tests_executed: false };
    }
    await git(isolated.worktreePath, ['diff', '--check']);
    let checks = [];
    if (runChecks) {
      // Fixed commands only. Model output cannot choose or modify this list.
      for (const [script, args] of [
        ['test:verified-engine', ['run', 'test:verified-engine']],
        ['audit:data', ['run', 'audit:data']]
      ]) {
        try {
          const result = await execFile('npm', args, {
            cwd: isolated.worktreePath, timeout: timeoutMs,
            maxBuffer: 4 * 1024 * 1024, windowsHide: true
          });
          checks.push({ command: script, status: 'PASS', stdout: result.stdout.slice(-12000), stderr: result.stderr.slice(-4000) });
        } catch (error) {
          checks.push({ command: script, status: 'FAIL', exit_code: error.code ?? null, stdout: String(error.stdout ?? '').slice(-12000), stderr: String(error.stderr ?? '').slice(-4000) });
          break;
        }
      }
    }
    const passed = checks.every(check => check.status === 'PASS');
    return {
      status: runChecks ? (passed ? 'PATCH_READY_FOR_REVIEW' : 'PATCH_NEEDS_REPAIR') : 'PATCH_APPLIED_CHECKS_SKIPPED',
      task_id: taskId, role: built.packet.assigned_role,
      base_commit: built.packet.base_commit, worktree_path: isolated.worktreePath,
      changed_paths: changed, patch_sha256: inference.content ? (await import('node:crypto')).createHash('sha256').update(diff).digest('hex') : null,
      checks, files_changed: true, tests_executed: runChecks,
      accepted_for_review: false, commit_created: false, pushed: false,
      merge_authorized: false, deploy_authorized: false,
      evidence_promotion_authorized: false, physical_equipment_control_authorized: false
    };
  } catch (error) {
    return {
      status: 'BLOCKED', reason: String(error?.message ?? error),
      task_id: taskId, worktree_path: isolated.worktreePath,
      files_changed: false, tests_executed: false, merge_authorized: false
    };
  }
}

/** Run independent task worktrees concurrently with a strict worker ceiling. */
export async function runParallelCodingWorkers({ workers, concurrency = 2 }) {
  if (!Array.isArray(workers) || !workers.length) return { status: 'BLOCKED', reason: 'WORKER_LIST_REQUIRED', results: [] };
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > MAX_WORKERS) {
    return { status: 'BLOCKED', reason: 'CONCURRENCY_OUT_OF_RANGE', results: [] };
  }
  const results = new Array(workers.length);
  let cursor = 0;
  const lanes = Array.from({ length: Math.min(concurrency, workers.length) }, async () => {
    while (true) {
      const index = cursor++;
      if (index >= workers.length) return;
      try { results[index] = await runCodingWorker(workers[index]); }
      catch (error) { results[index] = { status: 'BLOCKED', reason: String(error?.message ?? error) }; }
    }
  });
  await Promise.all(lanes);
  return {
    protocol: 'waveradar-parallel-coding-workers-v1',
    status: results.every(result => result?.status === 'PATCH_READY_FOR_REVIEW') ? 'ALL_PATCHES_READY_FOR_REVIEW' : 'REVIEW_REQUIRED',
    concurrency: Math.min(concurrency, workers.length),
    results,
    controls: { commits_created: false, pushes: false, merges: false, deployments: false, evidence_promotion: false }
  };
}
