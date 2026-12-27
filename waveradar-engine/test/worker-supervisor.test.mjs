import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, it } from 'node:test';
import { validateWorkerPatch, runParallelCodingWorkers } from '../src/worker-supervisor.mjs';

describe('WaveRadar parallel coding worker safety', () => {
  it('accepts only task-scoped text patches', () => {
    const diff = 'diff --git a/src/example.js b/src/example.js\n--- a/src/example.js\n+++ b/src/example.js\n@@ -1 +1 @@\n-old\n+new\n';
    assert.equal(validateWorkerPatch(diff, ['src/**']).status, 'PASS');
  });
  it('rejects paths outside scope and protected infrastructure paths', () => {
    const outside = 'diff --git a/docs/a.md b/docs/a.md\n--- a/docs/a.md\n+++ b/docs/a.md\n@@ -1 +1 @@\n-a\n+b\n';
    assert.equal(validateWorkerPatch(outside, ['src/**']).reason, 'PATCH_PATH_OUTSIDE_TASK_SCOPE:docs/a.md');
    const deps = 'diff --git a/package.json b/package.json\n--- a/package.json\n+++ b/package.json\n@@ -1 +1 @@\n-a\n+b\n';
    assert.equal(validateWorkerPatch(deps, ['**']).reason, 'PATCH_PATH_DENIED:package.json');
  });
  it('rejects binary, symlink, rename and oversized patches', () => {
    assert.equal(validateWorkerPatch('GIT binary patch\nabc', ['**']).reason, 'PATCH_BINARY_RENAME_OR_SYMLINK_FORBIDDEN');
    assert.equal(validateWorkerPatch('new file mode 120000\n', ['**']).reason, 'PATCH_BINARY_RENAME_OR_SYMLINK_FORBIDDEN');
    assert.equal(validateWorkerPatch('x'.repeat(512_001), ['**']).reason, 'PATCH_TOO_LARGE');
  });
  it('bounds parallel worker concurrency and fails closed on invalid input', async () => {
    const result = await runParallelCodingWorkers({ workers: [{}], concurrency: 5 });
    assert.equal(result.status, 'BLOCKED');
    assert.equal(result.reason, 'CONCURRENCY_OUT_OF_RANGE');
  });
  it('does not run workers when no task list exists', async () => {
    const result = await runParallelCodingWorkers({ workers: [], concurrency: 1 });
    assert.equal(result.status, 'BLOCKED');
    assert.equal(result.reason, 'WORKER_LIST_REQUIRED');
  });
});
