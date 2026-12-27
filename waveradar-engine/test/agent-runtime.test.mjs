import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { describe, it } from 'node:test';
import { canonicalJson } from '../src/engine.mjs';
import { validateAgentResult } from '../src/agent-runtime.mjs';

const { privateKey: testPrivate, publicKey: testPublic } = generateKeyPairSync('ed25519');
const { privateKey: workerPrivate, publicKey: workerPublic } = generateKeyPairSync('ed25519');
const { privateKey: contractPrivate, publicKey: contractPublic } = generateKeyPairSync('ed25519');
const trustStore = { 'agent-ci': { public_key: testPublic.export({ type: 'spki', format: 'pem' }).toString(), role: 'ci_attestor', organization: 'WaveRadar CI' }, 'builder-1': { public_key: workerPublic.export({ type: 'spki', format: 'pem' }).toString(), role: 'implementation_builder', organization: 'WaveRadar' }, 'contract-agent': { public_key: contractPublic.export({ type: 'spki', format: 'pem' }).toString(), role: 'agent_worker', worker_roles: ['contract_engineer'], organization: 'WaveRadar Engineering' } };
const signed = (subject, keyId = 'agent-ci') => { const key = keyId === 'builder-1' ? workerPrivate : testPrivate; const statement = { ...subject, algorithm: 'Ed25519', key_id: keyId }; return { ...statement, signature: sign(null, Buffer.from(canonicalJson(statement)), key).toString('base64') }; };
async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), 'waveradar-agent-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'artifacts'));
  const bytes = Buffer.from('agent-test-result\n');
  await writeFile(join(root, 'artifacts/test.tap'), bytes);
  return { root, artifact: { path: 'artifacts/test.tap', sha256: createHash('sha256').update(bytes).digest('hex') } };
}
const task = () => ({ task_id: 'evidence_ingestion.event_contract', status: 'READY_FOR_AGENT', assigned_role: 'Implementation Builder', scope: { base_commit: 'a'.repeat(40), allowed_paths: ['src/lib/**'] }, forbidden_actions: ['MERGE','DEPLOY'] });
function result(artifact) {
  const testRun = { run_id: 'run-1', status: 'PASS', exit_code: 0, commit: 'b'.repeat(40), command: 'node --test', artifact };
  const payload = { task_id: 'evidence_ingestion.event_contract', worker_id: 'builder-1', worker_role: 'Implementation Builder', base_commit: 'a'.repeat(40), head_commit: 'b'.repeat(40), changed_files: ['src/lib/dataContract.js'], performed_actions: [], test_runs: [{ ...testRun, attestation: signed(testRun) }] };
  return { ...payload, attestation: signed(payload, 'builder-1') };
}
function diff(files = ['src/lib/dataContract.js']) {
  const subject = { base_commit: 'a'.repeat(40), head_commit: 'b'.repeat(40), base_is_ancestor: true, changed_files: files };
  return { ...subject, attestation: signed(subject) };
}

describe('WaveRadar agent result boundary', () => {
  it('accepts only a scoped patch with exact commits and a trusted test artifact', async t => {
    const { root, artifact } = await setup(t);
    const report = await validateAgentResult({ task: task(), result: result(artifact), artifactRoot: root, trustStore, authoritativeDiff: diff() });
    assert.equal(report.status, 'PASS');
    assert.equal(report.accepted_for_review, true);
    assert.equal(report.merge_authorized, false);
  });
  it('does not execute a task that is still blocked by prerequisites', async t => {
    const { root, artifact } = await setup(t);
    const blockedTask = { ...task(), status: 'BLOCKED_BY_DEPENDENCY' };
    const report = await validateAgentResult({ task: blockedTask, result: result(artifact), artifactRoot: root, trustStore });
    assert.equal(report.status, 'BLOCKED');
    assert.ok(report.blockers.includes('TASK_NOT_DISPATCHABLE'));
  });
  it('rejects out-of-scope file changes and forbidden actions', async t => {
    const { root, artifact } = await setup(t);
    const candidate = result(artifact);
    candidate.changed_files.push('src/pages/Home.jsx');
    candidate.performed_actions.push('DEPLOY');
    const report = await validateAgentResult({ task: task(), result: candidate, artifactRoot: root, trustStore, authoritativeDiff: diff(['src/lib/dataContract.js','src/pages/Home.jsx']) });
    assert.equal(report.status, 'FAIL');
    assert.ok(report.errors.some(e => e.includes('CHANGED_FILE_OUTSIDE_SCOPE')));
    assert.ok(report.errors.includes('FORBIDDEN_ACTION_REPORTED:DEPLOY'));
  });
  it('accepts a specialist worker only when its trusted role allowlist includes the assigned role', async t => {
    const { root, artifact } = await setup(t);
    const specialistTask = { ...task(), assigned_role: 'Contract Engineer' };
    const base = result(artifact);
    const subject = { ...base };
    delete subject.attestation;
    const specialistSubject = { ...subject, worker_id: 'contract-agent', worker_role: 'Contract Engineer' };
    const statement = { ...specialistSubject, algorithm: 'Ed25519', key_id: 'contract-agent' };
    const specialistResult = {
      ...specialistSubject,
      attestation: {
        ...statement,
        signature: sign(null, Buffer.from(canonicalJson(statement)), contractPrivate).toString('base64')
      }
    };
    const review = await validateAgentResult({
      task: specialistTask,
      result: specialistResult,
      artifactRoot: root,
      trustStore,
      authoritativeDiff: diff()
    });
    assert.equal(review.status, 'PASS');
    assert.equal(review.accepted_for_review, true);
  });

  it('does not let a trusted key cross agent roles', async t => {
    const { root, artifact } = await setup(t);
    const wrongRoleTrust = { ...trustStore, 'builder-1': { ...trustStore['builder-1'], role: 'independent_reviewer' } };
    const report = await validateAgentResult({ task: task(), result: result(artifact), artifactRoot: root, trustStore: wrongRoleTrust, authoritativeDiff: diff() });
    assert.equal(report.status, 'BLOCKED');
    assert.ok(report.blockers.includes('WORKER_ROLE_TRUST_ANCHOR_REQUIRED'));
  });
  it('blocks self-reported changed-file lists without a signed authoritative diff', async t => {
    const { root, artifact } = await setup(t);
    const candidate = result(artifact);
    const report = await validateAgentResult({ task: task(), result: candidate, artifactRoot: root, trustStore });
    assert.equal(report.status, 'BLOCKED');
    assert.ok(report.blockers.includes('AUTHORITATIVE_DIFF_REQUIRED'));
  });
  it('rejects a worker that omits a file from the authoritative diff', async t => {
    const { root, artifact } = await setup(t);
    const report = await validateAgentResult({ task: task(), result: result(artifact), artifactRoot: root, trustStore, authoritativeDiff: diff(['src/lib/dataContract.js','src/lib/hidden-change.js']) });
    assert.equal(report.status, 'FAIL');
    assert.ok(report.errors.includes('WORKER_CHANGED_FILES_DO_NOT_MATCH_AUTHORITATIVE_DIFF'));
  });
  it('blocks mismatched base commits and untrusted test attestations', async t => {
    const { root, artifact } = await setup(t);
    const candidate = result(artifact); candidate.base_commit = 'c'.repeat(40);
    const report = await validateAgentResult({ task: task(), result: candidate, artifactRoot: root, trustStore: {}, authoritativeDiff: diff() });
    assert.equal(report.status, 'FAIL');
    assert.ok(report.errors.includes('BASE_COMMIT_MISMATCH'));
  });
});
