import assert from 'node:assert/strict';
import { evaluateRoutingPolicy } from '../src/lib/universalMindRoutingPolicy.js';

const task = {
  taskId: 'route-1', objective: 'Summarize public research',
  requiredCapabilities: ['reasoning'], dataClass: 'public',
  riskLevel: 'low', egressPolicy: 'public_only', operationalEligible: false,
};
const local = {
  providerId: 'qwen', adapterId: 'qwen-local', endpointId: 'local-runtime',
  enabled: true, authenticated: true, health: 'healthy',
  executionBoundary: 'local', capabilities: ['reasoning', 'coding'],
};
const hosted = {
  providerId: 'anthropic', adapterId: 'claude-hosted', endpointId: 'anthropic-api',
  enabled: true, authenticated: true, health: 'healthy',
  executionBoundary: 'server', capabilities: ['reasoning', 'coding'],
};

assert.equal(evaluateRoutingPolicy(task, []).allowed, false);
assert.equal(evaluateRoutingPolicy(task, [hosted]).allowed, true);
assert.equal(evaluateRoutingPolicy(task, [hosted]).status, 'ELIGIBLE_FOR_OWNER_DISPATCH_REVIEW');
assert.equal(evaluateRoutingPolicy(task, [hosted]).dispatchAuthorized, false);
assert.equal(evaluateRoutingPolicy(task, [{ ...hosted, authenticated: false }]).allowed, false);
assert.equal(evaluateRoutingPolicy(task, [{ ...hosted, health: 'degraded' }]).allowed, false);
assert.equal(evaluateRoutingPolicy(task, [{ ...hosted, providerId: 'made-up' }]).allowed, false);
assert.equal(evaluateRoutingPolicy({ ...task, requiredCapabilities: [] }, [local]).status, 'BLOCKED');

const projectTask = { ...task, dataClass: 'project', egressPolicy: 'approved_project', egressApprovalRef: 'approval/project-123' };
assert.equal(evaluateRoutingPolicy(projectTask, [hosted]).allowed, true);
assert.equal(evaluateRoutingPolicy({ ...projectTask, egressPolicy: 'owner_only' }, [hosted]).allowed, false);
const restrictedTask = { ...task, dataClass: 'restricted', egressPolicy: 'owner_only' };
assert.equal(evaluateRoutingPolicy(restrictedTask, [hosted]).allowed, false);
assert.equal(evaluateRoutingPolicy(restrictedTask, [local]).allowed, true);
const safetyTask = { ...task, dataClass: 'safety_critical', riskLevel: 'safety_critical', egressPolicy: 'owner_only', operationalEligible: false };
assert.equal(evaluateRoutingPolicy(safetyTask, [hosted]).allowed, false);
assert.equal(evaluateRoutingPolicy(safetyTask, [local]).allowed, true);
assert.equal(evaluateRoutingPolicy({ ...safetyTask, operationalEligible: true }, [local]).status, 'BLOCKED');
assert.equal(evaluateRoutingPolicy(task, [local]).dispatchAuthorized, false);

console.log('Universal Mind routing policy tests: PASS');
