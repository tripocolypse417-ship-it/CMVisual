/**
 * Default-deny policy layer for selecting already configured model adapters.
 * Pure policy only: no network calls, secrets, provider SDKs, or dispatch.
 */
import { getProviderProfile } from './universalMindProviderRegistry.js';
import { getModelOutputDisposition } from './universalMindQualification.js';

export const ROUTING_POLICY_VERSION = 'waveradar-routing-policy-v1';
export const DATA_CLASSES = Object.freeze(['public', 'project', 'restricted', 'safety_critical']);
export const RISK_LEVELS = Object.freeze(['low', 'moderate', 'high', 'safety_critical']);

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && value.trim().length > 0;

export function validateRoutingTask(task) {
  const errors = [];
  if (!object(task)) return ['TASK_MUST_BE_OBJECT'];
  if (!text(task.taskId)) errors.push('TASK_ID_REQUIRED');
  if (!text(task.objective)) errors.push('OBJECTIVE_REQUIRED');
  if (!Array.isArray(task.requiredCapabilities) || task.requiredCapabilities.length === 0 ||
      task.requiredCapabilities.some(value => !text(value))) errors.push('CAPABILITIES_REQUIRED');
  if (!DATA_CLASSES.includes(task.dataClass)) errors.push('DATA_CLASS_INVALID');
  if (!RISK_LEVELS.includes(task.riskLevel)) errors.push('RISK_LEVEL_INVALID');
  if (!['public_only', 'approved_project', 'owner_only'].includes(task.egressPolicy)) errors.push('EGRESS_POLICY_INVALID');
  if (task.riskLevel === 'safety_critical' && task.operationalEligible !== false) errors.push('SAFETY_CRITICAL_MUST_BE_NON_OPERATIONAL');
  return errors;
}

export function evaluateRoutingPolicy(task, adapters = []) {
  const errors = validateRoutingTask(task);
  if (errors.length) return Object.freeze({ status: 'BLOCKED', allowed: false, dispatchAuthorized: false, reason: 'INVALID_TASK', errors, candidates: [] });
  if (!Array.isArray(adapters)) return Object.freeze({ status: 'BLOCKED', allowed: false, dispatchAuthorized: false, reason: 'INVALID_ADAPTER_LIST', errors: ['ADAPTER_LIST_REQUIRED'], candidates: [] });

  const candidates = [];
  const rejected = [];
  for (const adapter of adapters) {
    const profile = getProviderProfile(adapter?.providerId);
    const adapterId = text(adapter?.adapterId) ? adapter.adapterId : null;
    if (!profile || !adapterId || !text(adapter?.endpointId)) {
      rejected.push({ adapterId, reason: 'UNKNOWN_PROVIDER_OR_INVALID_ADAPTER' }); continue;
    }
    // R007: a model artifact change invalidates its prior qualification.
    // Missing digests never qualify a model; they remain draft-only.
    const qualification = adapter.qualification && typeof adapter.qualification === 'object'
      ? adapter.qualification
      : null;
    const currentDigest = text(adapter.modelDigest) ? adapter.modelDigest : null;
    const qualifiedDigest = text(qualification?.modelDigest) ? qualification.modelDigest : null;
    if (qualification && (!qualifiedDigest || !currentDigest || qualifiedDigest !== currentDigest)) {
      rejected.push({ adapterId, reason: 'REQUIRE_REQUALIFICATION', ruleId: 'R007' }); continue;
    }
    if (adapter.enabled !== true || adapter.authenticated !== true || adapter.health !== 'healthy') {
      rejected.push({ adapterId, reason: 'NOT_AUTHENTICATED_ENABLED_AND_HEALTHY' }); continue;
    }
    if (!['server', 'local'].includes(adapter.executionBoundary)) {
      rejected.push({ adapterId, reason: 'EXECUTION_BOUNDARY_INVALID' }); continue;
    }
    if (!Array.isArray(adapter.capabilities) || !task.requiredCapabilities.every(cap => adapter.capabilities.includes(cap))) {
      rejected.push({ adapterId, reason: 'CAPABILITY_MISMATCH' }); continue;
    }
    if (['restricted', 'safety_critical'].includes(task.dataClass) && adapter.executionBoundary !== 'local') {
      rejected.push({ adapterId, reason: 'SENSITIVE_DATA_LOCAL_ONLY' }); continue;
    }
    if (adapter.executionBoundary === 'server') {
      if (task.dataClass === 'public' && task.egressPolicy !== 'public_only') {
        rejected.push({ adapterId, reason: 'PUBLIC_EGRESS_POLICY_REQUIRED' }); continue;
      }
      if (task.dataClass === 'project' && (task.egressPolicy !== 'approved_project' || !text(task.egressApprovalRef))) {
        rejected.push({ adapterId, reason: 'PROJECT_EGRESS_APPROVAL_REQUIRED' }); continue;
      }
    }
    candidates.push(Object.freeze({
      providerId: profile.id,
      adapterId,
      endpointId: adapter.endpointId,
      executionBoundary: adapter.executionBoundary,
      modelId: text(adapter.modelId) ? adapter.modelId : null,
      ...getModelOutputDisposition({ modelDigest: adapter.modelDigest, qualification }),
    }));
  }

  return Object.freeze({
    status: candidates.length ? 'ELIGIBLE_FOR_OWNER_DISPATCH_REVIEW' : 'BLOCKED',
    allowed: candidates.length > 0,
    dispatchAuthorized: false,
    reason: candidates.length ? 'POLICY_CHECKS_PASSED' : 'NO_ELIGIBLE_ADAPTER',
    errors: [],
    candidates: Object.freeze(candidates),
    rejected: Object.freeze(rejected),
  });
}
