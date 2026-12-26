import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { describe, it } from 'node:test';
import { canonicalJson, digestObject, evaluateProject, proposeCapability, transitionTask, validateRegistry, verifyArtifact } from '../src/engine.mjs';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
function signed(payload) { const statement = { ...payload, algorithm: 'Ed25519', key_id: 'test-ci-key' }; return { ...statement, signature: sign(null, Buffer.from(canonicalJson(statement)), privateKey).toString('base64') }; }
function registry() { return { capabilities: [{ id: 'core', name: 'Core', depends_on: [], gates: [{ id: 'schema', requires_test: true, allowed_evidence_classes: ['MEASURED'], requires_signature: true, requires_observed_time: true, remediation: 'Complete schema gate', agent_role: 'Contract Engineer', acceptance_criteria: ['schema valid'] }] }, { id: 'scene', name: 'Scene', depends_on: ['core'], gates: [{ id: 'spatial', requires_test: true, allowed_evidence_classes: ['INDEPENDENTLY_VALIDATED'], requires_signature: true, requires_observed_time: true, requires_independent_assessor: true, remediation: 'Validate spatial accuracy', agent_role: 'Validation Lead', acceptance_criteria: ['independent'] }] }] }; }
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'waveradar-mirror-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'artifacts'));
  const bytes = Buffer.from('reproducible test report\n');
  await writeFile(join(root, 'artifacts/test.txt'), bytes);
  return { root, artifact: { path: 'artifacts/test.txt', sha256: createHash('sha256').update(bytes).digest('hex') } };
}

describe('WaveRadar Verified Development Engine', () => {
  it('validates the dependency graph and rejects cycles', () => {
    assert.equal(validateRegistry(registry()).valid, true);
    const cyclic = registry(); cyclic.capabilities[0].depends_on = ['scene'];
    assert.ok(validateRegistry(cyclic).errors.some(e => e.startsWith('DEPENDENCY_CYCLE')));
  });
  it('blocks missing evidence and untrusted signatures rather than assuming success', async t => {
    const { root } = await fixture(t);
    const result = await evaluateProject({ registry: registry(), artifactRoot: root });
    assert.equal(result.status, 'BLOCKED');
    assert.equal(result.capabilities.core.gates[0].evidence_status, 'BLOCKED');
    assert.equal(result.operational_eligible, false);
  });
  it('rejects timezone-less and impossible observation timestamps', async t => {
    const { root, artifact } = await fixture(t);
    for (const observed_at of ['2026-12-26T12:00:00', '2026-02-30T12:00:00Z']) {
      const payload = { evidence_id: 'bad-time', capability_id: 'core', gate_id: 'schema', evidence_class: 'MEASURED', artifact, observed_at, method: 'controlled-test', source_ref: 'ci://run/1', owner_organization: 'WaveRadar' };
      const result = await evaluateProject({ registry: registry(), evidence: [{ ...payload, attestation: signed(payload) }], artifactRoot: root, trustStore: { 'test-ci-key': { public_key: publicPem, role: 'ci_attestor', organization: 'WaveRadar CI' } } });
      assert.equal(result.capabilities.core.gates[0].evidence_status, 'BLOCKED');
      assert.equal(result.capabilities.core.gates[0].evidence_reason, 'VALID_OBSERVATION_TIME_REQUIRED');
    }
  });
  it('requires verified artifacts and trusted signed evidence plus signed test report', async t => {
    const { root, artifact } = await fixture(t);
    const evidencePayload = { evidence_id: 'e1', capability_id: 'core', gate_id: 'schema', evidence_class: 'MEASURED', artifact, observed_at: '2026-12-26T12:00:00Z', method: 'controlled-test', source_ref: 'ci://run/1', owner_organization: 'WaveRadar' };
    const evidence = { ...evidencePayload, attestation: signed(evidencePayload) };
    const runPayload = { run_id: 'r1', capability_id: 'core', gate_id: 'schema', status: 'PASS', exit_code: 0, commit: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', command: 'node --test', test_artifact: artifact };
    const testRun = { ...runPayload, attestation: signed(runPayload) };
    const result = await evaluateProject({ registry: registry(), evidence: [evidence], testRuns: [testRun], artifactRoot: root, trustStore: { 'test-ci-key': { public_key: publicPem, role: 'ci_attestor', organization: 'WaveRadar CI' } }, targetCommit: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' });
    assert.equal(result.capabilities.core.status, 'PASS');
    assert.equal(result.capabilities.scene.status, 'BLOCKED');
    assert.equal(result.operational_eligible, false);
  });
  it('requires an independently trusted assessor identity, not a self-declared lab name', async t => {
    const { root, artifact } = await fixture(t);
    const { privateKey: assessorPrivate, publicKey: assessorPublic } = generateKeyPairSync('ed25519');
    const assessorPem = assessorPublic.export({ type: 'spki', format: 'pem' }).toString();
    const assessorTrust = { 'test-ci-key': { public_key: publicPem, role: 'ci_attestor', organization: 'WaveRadar CI' }, 'assessor-1': { public_key: assessorPem, role: 'independent_assessor', organization: 'External Lab' } };
    const p = { evidence_id: 'independent-1', capability_id: 'scene', gate_id: 'spatial', evidence_class: 'INDEPENDENTLY_VALIDATED', artifact, observed_at: '2026-12-26T12:00:00Z', method: 'pre-registered spatial trial', source_ref: 'lab://trial/1', owner_organization: 'WaveRadar', independent_assessor: 'assessor-1', assessor_organization: 'External Lab' };
    const statement = { ...p, algorithm: 'Ed25519', key_id: 'assessor-1' };
    const evidence = { ...statement, attestation: { ...statement, signature: sign(null, Buffer.from(canonicalJson(statement)), assessorPrivate).toString('base64') } };
    const commit = 'a'.repeat(40);
    const testPayload = { run_id: 'spatial-test', capability_id: 'scene', gate_id: 'spatial', status: 'PASS', exit_code: 0, commit, command: 'node --test', test_artifact: artifact };
    const sceneOnly = registry().capabilities.filter(cap => cap.id === 'scene').map(cap => ({ ...cap, depends_on: [] }));
    const result = await evaluateProject({ registry: { capabilities: sceneOnly }, evidence: [evidence], testRuns: [{ ...testPayload, attestation: signed(testPayload) }], artifactRoot: root, trustStore: assessorTrust, targetCommit: commit });
    assert.equal(result.capabilities.scene.gates[0].evidence_status, 'PASS');
    const selfSigned = { ...p, attestation: signed(p) };
    const rejected = await evaluateProject({ registry: { capabilities: sceneOnly }, evidence: [selfSigned], testRuns: [{ ...testPayload, attestation: signed(testPayload) }], artifactRoot: root, trustStore: assessorTrust, targetCommit: commit });
    assert.equal(rejected.capabilities.scene.gates[0].evidence_reason, 'ASSESSOR_IDENTITY_SIGNATURE_REQUIRED');
  });
  it('does not allow simulated evidence to satisfy independent field validation', async t => {
    const { root, artifact } = await fixture(t);
    const p = { evidence_id: 'sim', capability_id: 'scene', gate_id: 'spatial', evidence_class: 'SIMULATED', artifact, observed_at: '2026-12-26T12:00:00Z', method: 'simulation', source_ref: 'fixture://sim', owner_organization: 'WaveRadar', independent_assessor: 'self', assessor_organization: 'WaveRadar' };
    const result = await evaluateProject({ registry: registry(), evidence: [{ ...p, attestation: signed(p) }], artifactRoot: root, trustStore: { 'test-ci-key': { public_key: publicPem, role: 'ci_attestor', organization: 'WaveRadar CI' } } });
    assert.equal(result.capabilities.scene.gates[0].evidence_status, 'BLOCKED');
    assert.equal(result.capabilities.scene.operational_eligible, false);
  });
  it('detects artifact tampering and path traversal', async t => {
    const { root, artifact } = await fixture(t);
    await writeFile(join(root, 'artifacts/test.txt'), 'tampered');
    assert.equal((await verifyArtifact(root, artifact)).reason, 'ARTIFACT_DIGEST_MISMATCH');
    assert.equal((await verifyArtifact(root, { path: '../escape', sha256: artifact.sha256 })).reason, 'ARTIFACT_PATH_OUTSIDE_ROOT');
  });
  it('rejects PASS labels when exit code is missing or nonzero', async t => {
    const { root, artifact } = await fixture(t);
    for (const exitCode of [undefined, 1]) {
      const payload = { run_id: 'incomplete-' + String(exitCode), capability_id: 'core', gate_id: 'schema', status: 'PASS', ...(exitCode === undefined ? {} : { exit_code: exitCode }), commit: 'a'.repeat(40), command: 'node --test', test_artifact: artifact };
      const result = await evaluateProject({ registry: registry(), testRuns: [{ ...payload, attestation: signed(payload) }], artifactRoot: root, trustStore: { 'test-ci-key': { public_key: publicPem, role: 'ci_attestor', organization: 'WaveRadar CI' } }, targetCommit: 'a'.repeat(40) });
      assert.equal(result.capabilities.core.gates[0].test_status, 'FAIL');
    }
  });
  it('fails a gate when any matching-commit test run reports failure, even if another passes', async t => {
    const { root, artifact } = await fixture(t);
    const commit = 'a'.repeat(40);
    const passing = { run_id: 'pass', capability_id: 'core', gate_id: 'schema', status: 'PASS', exit_code: 0, commit, command: 'node --test', test_artifact: artifact };
    const failing = { run_id: 'fail', capability_id: 'core', gate_id: 'schema', status: 'FAIL', exit_code: 1, commit, command: 'node --test', test_artifact: artifact };
    const result = await evaluateProject({ registry: registry(), testRuns: [{ ...passing, attestation: signed(passing) }, { ...failing, attestation: signed(failing) }], artifactRoot: root, trustStore: { 'test-ci-key': { public_key: publicPem, role: 'ci_attestor', organization: 'WaveRadar CI' } }, targetCommit: commit });
    assert.equal(result.capabilities.core.gates[0].test_status, 'FAIL');
    const blocked = { run_id: 'blocked', capability_id: 'core', gate_id: 'schema', status: 'BLOCKED', commit, command: 'node --test' };
    const mixed = await evaluateProject({ registry: registry(), testRuns: [{ ...passing, attestation: signed(passing) }, blocked], artifactRoot: root, trustStore: { 'test-ci-key': { public_key: publicPem, role: 'ci_attestor', organization: 'WaveRadar CI' } }, targetCommit: commit });
    assert.equal(mixed.capabilities.core.gates[0].test_status, 'BLOCKED');
  });
  it('refuses test attestations from a different commit', async t => {
    const { root, artifact } = await fixture(t);
    const p = { run_id: 'r1', capability_id: 'core', gate_id: 'schema', status: 'PASS', exit_code: 0, commit: 'other-commit', command: 'node --test', test_artifact: artifact };
    const result = await evaluateProject({ registry: registry(), testRuns: [{ ...p, attestation: signed(p) }], artifactRoot: root, trustStore: { 'test-ci-key': { public_key: publicPem, role: 'ci_attestor', organization: 'WaveRadar CI' } }, targetCommit: 'expected-commit' });
    assert.equal(result.capabilities.core.gates[0].test_status, 'NOT_TESTED');
  });
  it('requires cryptographically signed independent review before task acceptance', () => {
    const { privateKey: reviewerPrivate, publicKey: reviewerPublic } = generateKeyPairSync('ed25519');
    const reviewerPem = reviewerPublic.export({ type: 'spki', format: 'pem' }).toString();
    const trustStore = { 'test-ci-key': { public_key: publicPem, role: 'ci_attestor', organization: 'WaveRadar CI' }, 'reviewer-2': { public_key: reviewerPem, role: 'independent_reviewer', organization: 'External Lab' } };
    const commit = 'a'.repeat(40);
    const testRun = { run_id: 'review-test', status: 'PASS', exit_code: 0, commit, command: 'node --test', test_artifact: { path: 'artifacts/test.tap', sha256: 'b'.repeat(64) } };
    const task = { task_id: 'core.schema', status: 'INDEPENDENT_REVIEW', implementer_id: 'builder-1', implementer_organization: 'WaveRadar', head_commit: commit, test_run: testRun, test_attestation: signed(testRun) };
    const reviewedAt = '2026-12-26T12:10:00Z';
    const reviewSubject = { task_id: task.task_id, reviewer_id: 'reviewer-2', commit, decision: 'ACCEPT', acceptance_criteria_verified: true, test_run_digest: digestObject(testRun), reviewed_at: reviewedAt };
    const reviewStatement = { ...reviewSubject, algorithm: 'Ed25519', key_id: 'reviewer-2' };
    const reviewAttestation = { ...reviewStatement, signature: sign(null, Buffer.from(canonicalJson(reviewStatement)), reviewerPrivate).toString('base64') };
    const actor = { role: 'Independent Reviewer', reviewer_id: 'reviewer-2', reviewed_at: reviewedAt, review_attestation: reviewAttestation };
    assert.equal(transitionTask(task, 'ACCEPTED', { ...actor, reviewer_id: 'builder-1' }, trustStore).reason, 'INDEPENDENT_REVIEWER_REQUIRED');
    assert.equal(transitionTask(task, 'ACCEPTED', actor, trustStore).accepted, true);
    assert.equal(transitionTask(task, 'ACCEPTED', { ...actor, review_attestation: { ...reviewAttestation, decision: 'REJECT' } }, trustStore).reason, 'REVIEW_ATTESTATION_ATTESTATION_SUBJECT_MISMATCH');
    assert.equal(transitionTask({ status: 'IMPLEMENTED' }, 'TESTED', { exit_code: 0, commit: 'abc' }).reason, 'VERIFIED_TEST_ARTIFACT_REQUIRED');
  });
  it('allows capability proposals without activating them', () => {
    const result = proposeCapability(registry(), { id: 'thermal_fusion', name: 'Thermal fusion', depends_on: ['scene'], gates: [{ id: 'thermal_contract', requires_test: true, allowed_evidence_classes: ['MEASURED'], requires_signature: true, requires_observed_time: true, remediation: 'Validate thermal input', agent_role: 'Sensor Engineer', acceptance_criteria: ['schema and sensor tests'] }] });
    assert.equal(result.status, 'PROPOSED_REQUIRES_REVIEW');
    assert.equal(result.activation, 'NOT_AUTHORIZED');
  });
  it('emits a bounded work queue with acceptance criteria and forbidden actions', async t => {
    const { root } = await fixture(t);
    const result = await evaluateProject({ registry: registry(), artifactRoot: root });
    assert.equal(result.development_queue[0].task_id, 'core.schema');
    assert.ok(result.development_queue[0].forbidden_actions.includes('DEPLOY'));
    assert.equal(result.development_queue[1].status, 'BLOCKED_BY_DEPENDENCY');
  });
});
