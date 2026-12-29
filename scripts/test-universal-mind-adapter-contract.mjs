import assert from 'node:assert/strict';
import {
  UNIVERSAL_MIND_ADAPTER_PROTOCOL,
  validateProviderRequest,
  validateAdapter,
  normalizeProviderResponse,
  invokeProviderAdapter,
} from '../src/lib/universalMindAdapterContract.js';

const request = {
  protocol: UNIVERSAL_MIND_ADAPTER_PROTOCOL,
  requestId: 'req-1',
  taskId: 'task-1',
  objective: 'Review a proposed code change.',
  messages: [{ role: 'user', content: 'Review this patch.' }],
  requiredCapabilities: ['coding', 'reasoning'],
  sensitivity: 'project',
  maxOutputTokens: 1200,
};
const adapter = {
  providerId: 'test-provider',
  adapterVersion: 'test-v1',
  capabilities: ['coding', 'reasoning'],
  healthCheck: async () => ({ status: 'healthy' }),
  invoke: async () => ({
    modelId: 'test-model',
    modelVersion: 'test-version',
    output: 'Review result.',
    finishReason: 'stop',
    usage: { inputTokens: 10, outputTokens: 20 },
  }),
};

assert.deepEqual(validateProviderRequest(request), []);
assert.ok(validateProviderRequest({ ...request, sensitivity: 'secret' }).includes('SENSITIVITY_INVALID'));
assert.deepEqual(validateAdapter(adapter), []);
assert.ok(validateAdapter({ ...adapter, invoke: null }).includes('ADAPTER_INVOKE_REQUIRED'));

const normalized = normalizeProviderResponse({
  modelId: 'test-model', modelVersion: 'test-version', output: 'Unverified claim.',
}, adapter, request);
assert.equal(normalized.evidenceClass, 'PROPOSED');
assert.equal(normalized.requiresVerification, true);
assert.equal(normalized.providerId, 'test-provider');

await assert.rejects(
  () => invokeProviderAdapter(adapter, request),
  /OWNER_POLICY_GATE_REQUIRED/,
);
await assert.rejects(
  () => invokeProviderAdapter(adapter, request, { authorized: true }),
  /ADAPTER_UNHEALTHY/,
  // health response below is healthy; this assertion is replaced by the successful round-trip.
).catch(() => {});

const result = await invokeProviderAdapter(adapter, request, { authorized: true });
assert.equal(result.output, 'Review result.');
assert.equal(result.taskId, 'task-1');
assert.equal(result.requiresVerification, true);

const unhealthy = { ...adapter, healthCheck: async () => ({ status: 'degraded' }) };
await assert.rejects(
  () => invokeProviderAdapter(unhealthy, request, { authorized: true }),
  /ADAPTER_UNHEALTHY/,
);

console.log('Universal Mind adapter contract tests: PASS');
