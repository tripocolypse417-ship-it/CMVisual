# WaveRadar Parallel Coding Workers

## Purpose

Extend the role registry and signed task scheduler into a bounded local coding-worker system. The target is parallel implementation by specialist roles, not merely parallel chat responses.

## Current implementation

`src/worker-supervisor.mjs` adds a local coding-worker cycle:

1. Resolve a task through the canonical dependency-aware dispatch packet.
2. Create a separate detached Git worktree at the exact task base commit.
3. Ask a loopback-only model adapter for a unified diff, not shell commands or executable instructions.
4. Validate every changed path against the task allowlist and a global denylist.
5. Reject binary patches, renames, symlinks, oversized diffs, path traversal, dependency manifests, workflows, credentials and platform configuration.
6. Apply the patch only in that worker's detached worktree.
7. Run only fixed repository test scripts; the model cannot choose commands.
8. Return the worktree path, changed files, patch digest and test results for independent review.

Multiple workers can run concurrently, each with a separate worktree. The concurrency ceiling is four; default recommendation is two to limit device/CI resource pressure.

## Execution requirements

- Node.js 22 or later.
- Git available in PATH.
- Dependencies installed in the repository.
- A local OpenAI-compatible model server bound to loopback, started by the operator.
- A development branch other than main/master.
- A project report generated for the exact target commit and task scopes.

No hosted inference endpoint is accepted by the existing local adapter. No model is bundled or installed by this change.

## Example integration

The supervisor is a library API and must be called by a reviewed operator CLI or service. Supply each worker with its own task ID and identical repository root, report, prompt registry and local endpoint. Set concurrency to 2 initially. Do not run multiple workers against the same task ID.

## What it does not do

- It does not commit or push worker branches.
- It does not merge, deploy, submit, purchase, delete source evidence, promote evidence or control equipment.
- It does not claim a patch is correct because tests pass.
- It does not bypass the signed worker-result and independent-review process.
- It does not prove field performance or operational readiness.

## Important limitations

The current implementation is an opt-in local worker library, not an always-on daemon. It creates persistent temporary worktrees so generated work can be inspected; operators must manage those worktrees after review. It does not install a local model, start a model server, or claim that workers are running when the model endpoint is unavailable. It intentionally does not auto-clean worktrees or auto-commit changes.

## Acceptance criteria for the next stage

- Add signed worker-result packaging bound to the exact patch digest and base commit.
- Add a trusted, separate reviewer identity and independent diff review.
- Add resource/time budgets, worker heartbeat, cancellation and crash recovery.
- Add a local operator CLI with explicit start/stop and status.
- Add test isolation in containers or OS sandboxes before allowing broader test suites.
- Add integration tests for two simultaneous distinct tasks, interrupted workers, malformed diffs, path escape attempts and stale worktrees.
