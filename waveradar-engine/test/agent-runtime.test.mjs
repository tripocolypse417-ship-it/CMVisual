import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { describe, it } from 'node:test';
import { canonicalJson } from '../src/engine.mjs';
import { validateAgentResult } from '../src/agent-runtime.mjs';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const trustStore = { 'agent-ci': publicKey.export({ type: 'spki', format: 'pem' }).toString() };
const signed = subject => { const statement = { ...subject, algorithm: 'Ed25519', key_id: 'agent-ci' }; return { ...statement, signature: sign(null, Buffer.from(canonicalJson(statement)), privateKey).toString('base64') }; };
async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), 'waveradar-agent-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'artifacts'));
  const bytes = Buffer.from('agent-test-result\n');
  await writeFile(join(root, 'artifacts/test.tap'), bytes);
  return { root, artifact: { path: 'artifacts/test.tap', sha256: createHash('sha256').update(bytes).digest('hex') } };
}
const task = { task_id: 'evidence_ingestion.event_contract', assigned_role: 'Implementation Builder', scope: { base_commit: 'base123', allowed_paths: ['src/lib/**'] }, forbidden_actions: ['MERGE','DEPLOY'] };
function result(artifact) {
  const run = { run_id: 'run-1', status: 'PASS', exit_code: 0, commit: 'head123', command: 'node --test', artifact };
  return { task_id: task.task_id, worker_id: 'builder-1', worker_role: 'Implementation Builder', base_commit: 'base123', head_commit: 'head123', changed_files: ['src/lib/dataContract.js'], performed_actions: [], test_runs: [{ ...run, attestation: signed(run) }] };
}

describe('WaveRadar agent result boundary', () => {
  it('accepts only a scoped patch with exact commits and a trusted test artifact', async t => {
    const { root, artifact } = await setup(t);
    const report = await validateAgentResult({ task, result: result(artifact), artifactRoot: root, trustStore });
    assert.equal(report.status, 'PASS');
    assert.equal(report.accepted_for_review, true);
    assert.equal(report.merge_authorized, false);
  });
  it('rejects out-of-scope file changes and forbidden actions', async t => {
    const { root, artifact } = await setup(t);
    const candidate = result(artifact);
    candidate.changed_files.push('src/pages/Home.jsx');
    candidate.performed_actions.push('DEPLOY');
    const report = await validateAgentResult({ task, result: candidate, artifactRoot: root, trustStore });
    assert.equal(report.status, 'FAIL');
    assert.ok(report.errors.some(e => e.includes('CHANGED_FILE_OUTSIDE_SCOPE')));
    assert.ok(report.errors.includes('FORBIDDEN_ACTION_REPORTED:DEPLOY'));
  });
  it('blocks mismatched base commits and untrusted test attestations', async t => {
    const { root, artifact } = await setup(t);
    const candidate = result(artifact); candidate.base_commit = 'wrong-base';
    const report = await validateAgentResult({ task, result: candidate, artifactRoot: root, trustStore: {} });
    assert.equal(report.status, 'FAIL');
    assert.ok(report.errors.includes('BASE_COMMIT_MISMATCH'));
  });
});
