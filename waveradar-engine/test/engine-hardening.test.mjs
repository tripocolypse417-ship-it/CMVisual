import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { describe, it } from 'node:test';
import { canonicalJson, evaluateProject, validateRegistry } from '../src/engine.mjs';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const trustStore = { 'reviewed-test-key': publicKey.export({ type: 'spki', format: 'pem' }).toString() };
const signed = subject => {
  const statement = { ...subject, algorithm: 'Ed25519', key_id: 'reviewed-test-key' };
  return { ...statement, signature: sign(null, Buffer.from(canonicalJson(statement)), privateKey).toString('base64') };
};
const registry = { capabilities: [{ id: 'sensor', name: 'Sensor', depends_on: [], gates: [{ id: 'capture', requires_test: true, allowed_evidence_classes: ['MEASURED'], requires_signature: true, requires_observed_time: true, remediation: 'Prove capture integrity', agent_role: 'Evidence Engineer', acceptance_criteria: ['signed source evidence','exact commit test'] }] }] };

async function tempArtifact(t) {
  const root = await mkdtemp(join(tmpdir(), 'waveradar-hardening-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'artifacts'));
  const bytes = Buffer.from('test-output\n');
  await writeFile(join(root, 'artifacts/test.txt'), bytes);
  return { root, artifact: { path: 'artifacts/test.txt', sha256: createHash('sha256').update(bytes).digest('hex') } };
}

describe('WaveRadar engine fail-closed hardening', () => {
  it('rejects empty capability registries', () => {
    assert.equal(validateRegistry({ capabilities: [] }).valid, false);
  });
  it('rejects a valid signature reused for altered evidence metadata', async t => {
    const { root, artifact } = await tempArtifact(t);
    const original = { evidence_id: 'e1', capability_id: 'sensor', gate_id: 'capture', evidence_class: 'MEASURED', artifact, observed_at: '2026-12-26T12:00:00Z', method: 'sensor-capture', source_ref: 'device://sensor-1', owner_organization: 'WaveRadar' };
    const substituted = { ...original, evidence_id: 'e2' };
    const run = { run_id: 'run-1', capability_id: 'sensor', gate_id: 'capture', status: 'PASS', exit_code: 0, commit: 'abc123', command: 'node --test', test_artifact: artifact };
    const result = await evaluateProject({ registry, evidence: [{ ...substituted, attestation: signed(original) }], testRuns: [{ ...run, attestation: signed(run) }], artifactRoot: root, trustStore, targetCommit: 'abc123' });
    assert.equal(result.capabilities.sensor.gates[0].evidence_status, 'FAIL');
  });
  it('refuses to accept test results without an exact target commit', async t => {
    const { root, artifact } = await tempArtifact(t);
    const evidence = { evidence_id: 'e1', capability_id: 'sensor', gate_id: 'capture', evidence_class: 'MEASURED', artifact, observed_at: '2026-12-26T12:00:00Z', method: 'sensor-capture', source_ref: 'device://sensor-1', owner_organization: 'WaveRadar' };
    const run = { run_id: 'run-1', capability_id: 'sensor', gate_id: 'capture', status: 'PASS', exit_code: 0, commit: 'abc123', command: 'node --test', test_artifact: artifact };
    const result = await evaluateProject({ registry, evidence: [{ ...evidence, attestation: signed(evidence) }], testRuns: [{ ...run, attestation: signed(run) }], artifactRoot: root, trustStore });
    assert.equal(result.capabilities.sensor.gates[0].test_status, 'NOT_TESTED');
  });
});
