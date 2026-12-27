import { createHash, createPublicKey, verify as cryptoVerify } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { resolve, relative, isAbsolute } from 'node:path';

export const ENGINE_VERSION = '1.1.0';
export const EVIDENCE_CLASSES = new Set(['MEASURED','DERIVED','INFERRED','PREDICTED','SIMULATED','UNKNOWN','UNAVAILABLE','INDEPENDENTLY_VALIDATED']);
const sha256 = value => createHash('sha256').update(value).digest('hex');
function isRfc3339(value) {
  if (typeof value !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|([+-])(\d{2}):(\d{2}))$/.exec(value);
  if (!m) return false;
  const [, ys, mos, ds, hs, mis, ss, zone, , offsetHours, offsetMinutes] = m;
  const [y, mo, d, h, mi, s] = [ys, mos, ds, hs, mis, ss].map(Number);
  if (mo < 1 || mo > 12 || h > 23 || mi > 59 || s > 59 || (zone !== 'Z' && (Number(offsetHours) > 23 || Number(offsetMinutes) > 59))) return false;
  const date = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d && Number.isFinite(Date.parse(value));
}
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
export const canonicalJson = value => JSON.stringify(canonical(value));
export const digestObject = value => sha256(Buffer.from(canonicalJson(value), 'utf8'));

function safeArtifactPath(root, file) {
  if (typeof file !== 'string' || !file.trim() || isAbsolute(file)) throw new Error('ARTIFACT_PATH_INVALID');
  const target = resolve(root, file), rel = relative(resolve(root), target);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error('ARTIFACT_PATH_OUTSIDE_ROOT');
  return target;
}

export async function verifyArtifact(root, artifact) {
  try {
    const target = await safeArtifactPath(root, artifact.path);
    const rootReal = await realpath(root), targetReal = await realpath(target);
    const rel = relative(rootReal, targetReal);
    if (rel.startsWith('..') || isAbsolute(rel)) return { status: 'FAIL', reason: 'ARTIFACT_SYMLINK_ESCAPES_ROOT' };
    const bytes = await readFile(targetReal), actual = sha256(bytes);
    return actual === String(artifact.sha256).toLowerCase() ? { status: 'PASS', sha256: actual, bytes: bytes.length } : { status: 'FAIL', reason: 'ARTIFACT_DIGEST_MISMATCH', expected: artifact.sha256, actual };
  } catch (error) {
    return { status: 'BLOCKED', reason: error.code === 'ENOENT' ? 'ARTIFACT_MISSING' : error.message };
  }
}

/** Verify a signature AND bind it to the exact outer evidence/test-run record. */
export function verifyAttestation(statement, trustStore = {}, expectedPayload = null) {
  if (!statement || statement.algorithm !== 'Ed25519' || !statement.key_id || !statement.signature) return { status: 'BLOCKED', reason: 'SIGNED_ATTESTATION_REQUIRED' };
  const trustedIdentity = trustStore[statement.key_id];
  const publicKeyPem = typeof trustedIdentity === 'string' ? trustedIdentity : trustedIdentity?.public_key;
  if (!publicKeyPem) return { status: 'BLOCKED', reason: 'SIGNING_KEY_NOT_TRUSTED' };
  try {
    const payload = { ...statement }; delete payload.signature;
    if (expectedPayload) {
      const expected = { ...expectedPayload, algorithm: statement.algorithm, key_id: statement.key_id };
      if (canonicalJson(payload) !== canonicalJson(expected)) return { status: 'FAIL', reason: 'ATTESTATION_SUBJECT_MISMATCH' };
    }
    const valid = cryptoVerify(null, Buffer.from(canonicalJson(payload)), createPublicKey(publicKeyPem), Buffer.from(statement.signature, 'base64'));
    return valid ? { status: 'PASS', key_id: statement.key_id, identity: typeof trustedIdentity === 'object' ? { role: trustedIdentity.role ?? null, organization: trustedIdentity.organization ?? null, worker_roles: Array.isArray(trustedIdentity.worker_roles) ? [...trustedIdentity.worker_roles] : [] } : null } : { status: 'FAIL', reason: 'ATTESTATION_SIGNATURE_INVALID' };
  } catch { return { status: 'FAIL', reason: 'ATTESTATION_SIGNATURE_INVALID' }; }
}

function evidenceCanSatisfy(evidence, gate, trustStore) {
  if (!evidence.evidence_id || !evidence.capability_id || !evidence.gate_id) return { status: 'FAIL', reason: 'EVIDENCE_IDENTITY_INCOMPLETE' };
  if (!EVIDENCE_CLASSES.has(evidence.evidence_class)) return { status: 'FAIL', reason: 'EVIDENCE_CLASS_INVALID' };
  if (!gate.allowed_evidence_classes.includes(evidence.evidence_class)) return { status: 'BLOCKED', reason: 'EVIDENCE_CLASS_NOT_ALLOWED' };
  if (!evidence.artifact || !/^[a-f0-9]{64}$/i.test(evidence.artifact.sha256 ?? '')) return { status: 'BLOCKED', reason: 'ARTIFACT_DIGEST_REQUIRED' };
  if (gate.requires_independent_assessor && (!evidence.independent_assessor || !evidence.assessor_organization || !evidence.owner_organization || evidence.assessor_organization === evidence.owner_organization)) return { status: 'BLOCKED', reason: 'INDEPENDENT_ASSESSOR_REQUIRED' };
  let attestationCheck = null;
  if (gate.requires_signature) {
    const { attestation, ...subject } = evidence;
    attestationCheck = verifyAttestation(attestation, trustStore, subject);
    if (attestationCheck.status !== 'PASS') return attestationCheck;
  }
  if (gate.requires_independent_assessor) {
    if (!attestationCheck || attestationCheck.key_id !== evidence.independent_assessor) return { status: 'BLOCKED', reason: 'ASSESSOR_IDENTITY_SIGNATURE_REQUIRED' };
    if (attestationCheck.identity?.role !== 'independent_assessor' || attestationCheck.identity?.organization !== evidence.assessor_organization) return { status: 'BLOCKED', reason: 'ASSESSOR_TRUST_ANCHOR_MISMATCH' };
  }
  if (gate.requires_observed_time && !isRfc3339(evidence.observed_at)) return { status: 'BLOCKED', reason: 'VALID_OBSERVATION_TIME_REQUIRED' };
  if (!evidence.method || !evidence.source_ref) return { status: 'BLOCKED', reason: 'METHOD_AND_SOURCE_REFERENCE_REQUIRED' };
  return { status: 'PASS', evidence_id: evidence.evidence_id };
}

export function validateRegistry(registry) {
  const errors = [];
  if (!Array.isArray(registry?.capabilities) || registry.capabilities.length === 0) errors.push('CAPABILITY_REGISTRY_EMPTY');
  const ids = new Set();
  for (const cap of registry?.capabilities ?? []) {
    if (!cap.id || ids.has(cap.id)) errors.push('CAPABILITY_ID_MISSING_OR_DUPLICATE');
    ids.add(cap.id);
    if (!Array.isArray(cap.gates) || cap.gates.length === 0) errors.push('CAPABILITY_HAS_NO_GATES:' + cap.id);
    const gateIds = new Set();
    for (const gate of cap.gates ?? []) {
      if (!gate.id || gateIds.has(gate.id)) errors.push('GATE_ID_MISSING_OR_DUPLICATE:' + cap.id);
      gateIds.add(gate.id);
      if (!Array.isArray(gate.allowed_evidence_classes) || !gate.allowed_evidence_classes.length) errors.push('GATE_EVIDENCE_POLICY_MISSING:' + cap.id + '.' + gate.id);
      if (typeof gate.requires_test !== 'boolean' || !gate.remediation || !gate.agent_role || !Array.isArray(gate.acceptance_criteria) || !gate.acceptance_criteria.length) errors.push('GATE_CONTRACT_INCOMPLETE:' + cap.id + '.' + gate.id);
      if (gate.requires_independent_assessor && !gate.requires_signature) errors.push('INDEPENDENT_ASSESSOR_REQUIRES_SIGNATURE:' + cap.id + '.' + gate.id);
    }
  }
  for (const cap of registry?.capabilities ?? []) for (const dep of cap.depends_on ?? []) if (!ids.has(dep)) errors.push('UNKNOWN_DEPENDENCY:' + cap.id + '->' + dep);
  const byId = new Map((registry?.capabilities ?? []).map(c => [c.id, c]));
  const visiting = new Set(), visited = new Set(), ordered = [];
  function visit(id) {
    if (visiting.has(id)) { errors.push('DEPENDENCY_CYCLE:' + id); return; }
    if (visited.has(id)) return;
    visiting.add(id);
    for (const dep of byId.get(id)?.depends_on ?? []) if (byId.has(dep)) visit(dep);
    visiting.delete(id); visited.add(id); if (byId.has(id)) ordered.push(byId.get(id));
  }
  for (const id of ids) visit(id);
  return { valid: errors.length === 0, errors: [...new Set(errors)], ordered };
}

export async function evaluateProject({ registry, evidence = [], testRuns = [], artifactRoot = '.', trustStore = {}, targetCommit = null }) {
  const registryCheck = validateRegistry(registry);
  if (!registryCheck.valid) return { engine_version: ENGINE_VERSION, status: 'FAIL', registry_errors: registryCheck.errors, operational_eligible: false, capabilities: {}, development_queue: [], policy: { no_automatic_evidence_promotion: true, no_automatic_merge_or_deploy: true } };
  const evidenceByGate = new Map(), testByGate = new Map();
  for (const item of evidence) { const key = `${item.capability_id}::${item.gate_id}`; if (!evidenceByGate.has(key)) evidenceByGate.set(key, []); evidenceByGate.get(key).push(item); }
  for (const run of testRuns) { const key = `${run.capability_id}::${run.gate_id}`; if (!testByGate.has(key)) testByGate.set(key, []); testByGate.get(key).push(run); }
  const capabilities = {};
  for (const cap of registryCheck.ordered) {
    const blockers = [], failures = [], gates = [];
    for (const gate of cap.gates) {
      const candidates = evidenceByGate.get(`${cap.id}::${gate.id}`) ?? [];
      let evidenceStatus = 'BLOCKED', evidenceReason = 'REQUIRED_EVIDENCE_MISSING';
      for (const item of candidates) {
        const check = evidenceCanSatisfy(item, gate, trustStore);
        if (check.status === 'PASS') {
          const artifact = await verifyArtifact(artifactRoot, item.artifact);
          if (artifact.status === 'PASS') { evidenceStatus = 'PASS'; evidenceReason = null; break; }
          evidenceStatus = artifact.status; evidenceReason = artifact.reason;
        } else if (check.status === 'FAIL') { evidenceStatus = 'FAIL'; evidenceReason = check.reason; }
        else if (evidenceStatus !== 'FAIL') { evidenceStatus = 'BLOCKED'; evidenceReason = check.reason; }
      }
      const testCandidates = testByGate.get(`${cap.id}::${gate.id}`) ?? [];
      let testStatus = 'PASS';
      if (gate.requires_test) {
        testStatus = 'NOT_TESTED';
        let sawMatchingFailure = false;
        let sawBlockedRun = false;
        let sawVerifiedPass = false;
        for (const run of testCandidates) {
          if (!targetCommit || run.commit !== targetCommit) continue;
          if (run.status === 'FAIL' || (run.status === 'PASS' && run.exit_code !== 0)) { sawMatchingFailure = true; continue; }
          if (run.status === 'NOT_TESTED') continue;
          if (run.status !== 'PASS') { sawBlockedRun = true; continue; }
          if (run.exit_code !== 0 || !/^[a-f0-9]{40}$/i.test(run.commit ?? '') || !run.command || !run.test_artifact?.path || !/^[a-f0-9]{64}$/i.test(run.test_artifact?.sha256 ?? '')) { sawBlockedRun = true; continue; }
          const artifactCheck = await verifyArtifact(artifactRoot, run.test_artifact);
          if (artifactCheck.status !== 'PASS') { if (artifactCheck.status === 'FAIL') sawMatchingFailure = true; else sawBlockedRun = true; continue; }
          const { attestation, ...subject } = run;
          const attestationCheck = verifyAttestation(attestation, trustStore, subject);
          if (attestationCheck.status === 'PASS' && attestationCheck.identity?.role === 'ci_attestor') sawVerifiedPass = true;
          else if (attestationCheck.status === 'FAIL') sawMatchingFailure = true;
          else sawBlockedRun = true;
        }
        if (sawMatchingFailure) testStatus = 'FAIL';
        else if (sawBlockedRun) testStatus = 'BLOCKED';
        else if (sawVerifiedPass) testStatus = 'PASS';
      }
      if (evidenceStatus === 'FAIL' || testStatus === 'FAIL') failures.push(gate.id);
      else if (evidenceStatus !== 'PASS' || testStatus !== 'PASS') blockers.push(gate.id);
      gates.push({ gate_id: gate.id, evidence_status: evidenceStatus, evidence_reason: evidenceReason, test_status: testStatus, required: true });
    }
    const dependencyStates = (cap.depends_on ?? []).map(id => ({ id, status: capabilities[id]?.status ?? 'BLOCKED' }));
    const failedDependency = dependencyStates.find(x => x.status === 'FAIL');
    const blockedDependency = dependencyStates.find(x => x.status !== 'PASS');
    if (failedDependency) failures.push(`DEPENDENCY:${failedDependency.id}`);
    else if (blockedDependency) blockers.push(`DEPENDENCY:${blockedDependency.id}`);
    const status = failures.length ? 'FAIL' : blockers.length ? 'BLOCKED' : 'PASS';
    capabilities[cap.id] = { id: cap.id, name: cap.name, status, gates, blockers: [...new Set(blockers)], failures: [...new Set(failures)], dependencies: dependencyStates, operational_eligible: false };
  }
  const tasks = planWork({ capabilities: registryCheck.ordered }, capabilities, targetCommit);
  const summary = Object.values(capabilities).reduce((a, c) => { a[c.status.toLowerCase()]++; return a; }, { pass: 0, blocked: 0, fail: 0 });
  const report = { engine_version: ENGINE_VERSION, registry_errors: [], generated_at: new Date().toISOString(), status: summary.fail ? 'FAIL' : summary.blocked ? 'BLOCKED' : 'PASS', summary, operational_eligible: false, capabilities, development_queue: tasks, policy: { simulations_are_not_field_evidence: true, independent_validation_requires_external_assessor: true, no_automatic_evidence_promotion: true, no_automatic_merge_or_deploy: true } };
  report.report_digest = digestObject({ ...report, generated_at: undefined, report_digest: undefined });
  return report;
}

export function planWork(registry, states, targetCommit = null) {
  const tasks = [];
  for (const cap of registry.capabilities) {
    const state = states[cap.id];
    if (state.status === 'PASS') continue;
    for (const gate of state.gates) {
      if (gate.evidence_status === 'PASS' && gate.test_status === 'PASS') continue;
      const spec = cap.gates.find(g => g.id === gate.gate_id);
      const dependencyBlocked = state.dependencies.some(d => d.status !== 'PASS');
      const allowedPaths = spec.allowed_paths ?? [];
      const taskStatus = dependencyBlocked ? 'BLOCKED_BY_DEPENDENCY' : !targetCommit ? 'BLOCKED_BY_BASE_COMMIT' : !allowedPaths.length ? 'BLOCKED_BY_SCOPE' : 'READY_FOR_AGENT';
      tasks.push({ task_id: `${cap.id}.${spec.id}`, capability_id: cap.id, gate_id: spec.id, title: spec.remediation, assigned_role: spec.agent_role, status: taskStatus, blocked_by: state.dependencies.filter(d => d.status !== 'PASS').map(d => d.id), scope: { allowed_paths: allowedPaths, base_commit: targetCommit }, acceptance_criteria: spec.acceptance_criteria, required_artifacts: ['commit_sha','changed_files','test_command','exit_code','test_artifact_sha256','reviewer_id','evidence_refs'], forbidden_actions: ['MERGE','DEPLOY','SUBMIT','PURCHASE','DELETE_SOURCE_EVIDENCE','PROMOTE_EVIDENCE','CONTROL_PHYSICAL_EQUIPMENT'] });
    }
  }
  return tasks;
}

const TASK_TRANSITIONS = { READY_FOR_AGENT: ['IN_PROGRESS','BLOCKED'], IN_PROGRESS: ['IMPLEMENTED','BLOCKED'], IMPLEMENTED: ['TESTED','BLOCKED'], TESTED: ['INDEPENDENT_REVIEW','BLOCKED'], INDEPENDENT_REVIEW: ['ACCEPTED','IMPLEMENTED','BLOCKED'], ACCEPTED: [], BLOCKED: ['READY_FOR_AGENT'] };
export function transitionTask(task, nextStatus, actor, trustStore = {}) {
  if (!TASK_TRANSITIONS[task.status]?.includes(nextStatus)) return { accepted: false, reason: 'INVALID_TASK_STATE_TRANSITION' };
  if (nextStatus === 'IN_PROGRESS' && actor?.role !== task.assigned_role) return { accepted: false, reason: 'ASSIGNED_AGENT_ROLE_REQUIRED' };
  if (nextStatus === 'ACCEPTED') {
    if (actor?.role !== 'Independent Reviewer' || !actor?.reviewer_id || actor.reviewer_id === task.implementer_id) return { accepted: false, reason: 'INDEPENDENT_REVIEWER_REQUIRED' };
    if (!task.task_id || !/^[a-f0-9]{40}$/i.test(task.head_commit ?? '') || !task.test_run || !task.test_attestation || !actor.review_attestation) return { accepted: false, reason: 'SIGNED_REVIEW_PACKAGE_REQUIRED' };
    if (task.test_run.commit !== task.head_commit || task.test_run.status !== 'PASS' || task.test_run.exit_code !== 0 || !task.test_run.test_artifact?.path || !/^[a-f0-9]{64}$/i.test(task.test_run.test_artifact?.sha256 ?? '')) return { accepted: false, reason: 'VERIFIED_TEST_RUN_REQUIRED' };
    const testCheck = verifyAttestation(task.test_attestation, trustStore, task.test_run);
    if (testCheck.status !== 'PASS' || testCheck.identity?.role !== 'ci_attestor') return { accepted: false, reason: 'TRUSTED_CI_TEST_ATTESTATION_REQUIRED' };
    if (actor.review_attestation.key_id !== actor.reviewer_id || !isRfc3339(actor.reviewed_at)) return { accepted: false, reason: 'REVIEWER_IDENTITY_OR_TIME_INVALID' };
    const reviewSubject = { task_id: task.task_id, reviewer_id: actor.reviewer_id, commit: task.head_commit, decision: 'ACCEPT', acceptance_criteria_verified: true, test_run_digest: digestObject(task.test_run), reviewed_at: actor.reviewed_at };
    const reviewCheck = verifyAttestation(actor.review_attestation, trustStore, reviewSubject);
    if (reviewCheck.status !== 'PASS') return { accepted: false, reason: 'REVIEW_ATTESTATION_' + reviewCheck.reason };
    if (reviewCheck.identity?.role !== 'independent_reviewer' || !reviewCheck.identity?.organization || reviewCheck.identity.organization === task.implementer_organization) return { accepted: false, reason: 'REVIEWER_TRUST_ANCHOR_NOT_INDEPENDENT' };
  }
  if (nextStatus === 'TESTED' && (!actor?.test_artifact_verified || !actor?.test_attestation_verified || actor?.exit_code !== 0 || !actor?.commit)) return { accepted: false, reason: 'VERIFIED_TEST_ARTIFACT_REQUIRED' };
  return { accepted: true, task: { ...task, status: nextStatus, ...(nextStatus === 'ACCEPTED' ? { reviewer_id: actor.reviewer_id, reviewer_organization: trustStore[actor.reviewer_id].organization, accepted_at: actor.reviewed_at, accepted_commit: task.head_commit } : {}) } };
}

export function proposeCapability(registry, proposal) {
  if (!proposal || !/^[a-z][a-z0-9_]{2,63}$/.test(proposal.id ?? '') || !proposal.name || !Array.isArray(proposal.depends_on) || !Array.isArray(proposal.gates) || !proposal.gates.length) return { accepted: false, status: 'REJECTED', reason: 'CAPABILITY_PROPOSAL_SCHEMA_INVALID' };
  if ((registry.capabilities ?? []).some(cap => cap.id === proposal.id)) return { accepted: false, status: 'REJECTED', reason: 'CAPABILITY_ALREADY_EXISTS' };
  const candidate = { ...registry, capabilities: [...registry.capabilities, { ...proposal, lifecycle: 'PROPOSED' }] };
  const validation = validateRegistry(candidate);
  if (!validation.valid) return { accepted: false, status: 'REJECTED', reason: 'CAPABILITY_GRAPH_INVALID', errors: validation.errors };
  return { accepted: true, status: 'PROPOSED_REQUIRES_REVIEW', proposal: { ...proposal, lifecycle: 'PROPOSED', operational_eligible: false }, graph_validation: 'PASS', activation: 'NOT_AUTHORIZED' };
}
