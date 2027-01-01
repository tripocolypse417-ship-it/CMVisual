/**
 * Transport-independent contract for Universal Mind model adapters.
 *
 * This module intentionally contains no HTTP client, credentials, provider SDK,
 * or network behavior. Concrete adapters must live server-side and be added only
 * after explicit account setup and security review.
 */

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isNonEmpty = value => typeof value === 'string' && value.trim().length > 0;

export const UNIVERSAL_MIND_ADAPTER_PROTOCOL = 'waveradar-model-adapter-v1';

export function validateProviderRequest(request) {
  const errors = [];
  if (!isObject(request)) return ['REQUEST_MUST_BE_OBJECT'];
  if (request.protocol !== UNIVERSAL_MIND_ADAPTER_PROTOCOL) errors.push('REQUEST_PROTOCOL_INVALID');
  if (!isNonEmpty(request.requestId)) errors.push('REQUEST_ID_REQUIRED');
  if (!isNonEmpty(request.taskId)) errors.push('TASK_ID_REQUIRED');
  if (!isNonEmpty(request.objective)) errors.push('OBJECTIVE_REQUIRED');
  if (!Array.isArray(request.messages) || request.messages.length === 0) errors.push('MESSAGES_REQUIRED');
  else if (request.messages.some(message => !isObject(message) ||
    !['system', 'user', 'assistant'].includes(message.role) || !isNonEmpty(message.content))) {
    errors.push('MESSAGE_INVALID');
  }
  if (!Array.isArray(request.requiredCapabilities) ||
    request.requiredCapabilities.some(capability => !isNonEmpty(capability))) {
    errors.push('REQUIRED_CAPABILITIES_INVALID');
  }
  if (!['public', 'project', 'restricted'].includes(request.sensitivity)) errors.push('SENSITIVITY_INVALID');
  if (request.maxOutputTokens != null &&
    (!Number.isInteger(request.maxOutputTokens) || request.maxOutputTokens < 1 || request.maxOutputTokens > 32768)) {
    errors.push('OUTPUT_TOKEN_LIMIT_INVALID');
  }
  return errors;
}

export function validateAdapter(adapter) {
  const errors = [];
  if (!isObject(adapter)) return ['ADAPTER_MUST_BE_OBJECT'];
  if (!isNonEmpty(adapter.providerId)) errors.push('ADAPTER_PROVIDER_REQUIRED');
  if (!isNonEmpty(adapter.adapterVersion)) errors.push('ADAPTER_VERSION_REQUIRED');
  if (!Array.isArray(adapter.capabilities) || adapter.capabilities.some(value => !isNonEmpty(value))) {
    errors.push('ADAPTER_CAPABILITIES_INVALID');
  }
  if (typeof adapter.invoke !== 'function') errors.push('ADAPTER_INVOKE_REQUIRED');
  if (typeof adapter.healthCheck !== 'function') errors.push('ADAPTER_HEALTH_CHECK_REQUIRED');
  return errors;
}

export function normalizeProviderResponse(response, adapter, request) {
  if (!isObject(response)) throw new TypeError('PROVIDER_RESPONSE_MUST_BE_OBJECT');
  if (!isNonEmpty(response.output)) throw new TypeError('PROVIDER_OUTPUT_REQUIRED');
  if (!isNonEmpty(adapter?.providerId)) throw new TypeError('PROVIDER_ID_REQUIRED');
  if (!isNonEmpty(response.modelId)) throw new TypeError('MODEL_ID_REQUIRED');
  if (!isNonEmpty(response.modelVersion)) throw new TypeError('MODEL_VERSION_REQUIRED');

  return Object.freeze({
    protocol: UNIVERSAL_MIND_ADAPTER_PROTOCOL,
    requestId: request.requestId,
    taskId: request.taskId,
    providerId: adapter.providerId,
    adapterVersion: adapter.adapterVersion,
    modelId: response.modelId,
    modelVersion: response.modelVersion,
    output: response.output,
    finishReason: isNonEmpty(response.finishReason) ? response.finishReason : 'unknown',
    usage: isObject(response.usage) ? Object.freeze({ ...response.usage }) : null,
    receivedAt: isNonEmpty(response.receivedAt) ? response.receivedAt : null,
    sourceRefs: Array.isArray(response.sourceRefs) ? Object.freeze([...response.sourceRefs]) : Object.freeze([]),
    evidenceClass: 'PROPOSED',
    requiresVerification: true,
  });
}

/**
 * Invoke only a concrete adapter that has passed the adapter contract.
 * Authorization, provider enablement, sensitivity policy, and health gating
 * must be enforced by the server-side gateway before calling this function.
 */
export async function invokeProviderAdapter(adapter, request, context = {}) {
  const adapterErrors = validateAdapter(adapter);
  const requestErrors = validateProviderRequest(request);
  if (adapterErrors.length) throw new TypeError(`ADAPTER_INVALID:${adapterErrors.join(',')}`);
  if (requestErrors.length) throw new TypeError(`REQUEST_INVALID:${requestErrors.join(',')}`);
  if (!context || context.authorized !== true) throw new Error('OWNER_POLICY_GATE_REQUIRED');
  if (request.requiredCapabilities.some(capability => !adapter.capabilities.includes(capability))) {
    throw new Error('ADAPTER_CAPABILITY_MISMATCH');
  }

  const health = await adapter.healthCheck({ signal: context.signal });
  if (!isObject(health) || health.status !== 'healthy') throw new Error('ADAPTER_UNHEALTHY');

  const response = await adapter.invoke(request, { signal: context.signal });
  return normalizeProviderResponse(response, adapter, request);
}
