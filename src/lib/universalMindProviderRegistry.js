/**
 * Provider-neutral registry for WaveRadar Universal Mind.
 *
 * Registry entries describe candidate capabilities and deployment options only.
 * They do not imply an account connection, entitlement, API key, or live adapter.
 * A provider becomes routable only after an authenticated adapter is explicitly
 * configured and passes its connection and safety checks.
 */

export const PROVIDER_REGISTRY_VERSION = 'waveradar-provider-registry-v1';

const freezeProfile = profile => Object.freeze({
  ...profile,
  capabilities: Object.freeze([...profile.capabilities]),
  roles: Object.freeze([...profile.roles]),
  deployment: Object.freeze([...profile.deployment]),
});

export const PROVIDER_PROFILES = Object.freeze([
  freezeProfile({
    id: 'openai',
    name: 'OpenAI',
    products: ['ChatGPT', 'OpenAI API'],
    status: 'session_only',
    roles: ['coordination', 'reasoning', 'tool_orchestration', 'coding', 'multimodal'],
    capabilities: ['reasoning', 'coding', 'vision', 'audio', 'structured_output', 'tool_use'],
    deployment: ['hosted_api'],
    adapterRequired: true,
  }),
  freezeProfile({
    id: 'anthropic',
    name: 'Anthropic',
    products: ['Claude'],
    status: 'not_connected',
    roles: ['engineering_review', 'architecture_critique', 'coding', 'long_context_analysis'],
    capabilities: ['reasoning', 'coding', 'vision', 'long_context', 'tool_use', 'structured_output'],
    deployment: ['hosted_api'],
    adapterRequired: true,
  }),
  freezeProfile({
    id: 'google',
    name: 'Google',
    products: ['Gemini'],
    status: 'not_connected',
    roles: ['multimodal_analysis', 'research_assistance', 'video_understanding', 'coding'],
    capabilities: ['reasoning', 'coding', 'vision', 'audio', 'video', 'long_context', 'structured_output'],
    deployment: ['hosted_api'],
    adapterRequired: true,
  }),
  freezeProfile({
    id: 'perplexity',
    name: 'Perplexity',
    products: ['Perplexity'],
    status: 'not_connected',
    roles: ['source_discovery', 'web_research', 'citation_assistance'],
    capabilities: ['web_search', 'source_citations', 'research'],
    deployment: ['hosted_service', 'hosted_api'],
    adapterRequired: true,
  }),
  freezeProfile({
    id: 'deepseek',
    name: 'DeepSeek',
    products: ['DeepSeek models'],
    status: 'not_connected',
    roles: ['reasoning', 'coding', 'mathematical_analysis'],
    capabilities: ['reasoning', 'coding', 'math', 'structured_output'],
    deployment: ['hosted_api'],
    adapterRequired: true,
  }),
  freezeProfile({
    id: 'qwen',
    name: 'Qwen',
    products: ['Qwen open-weight model families'],
    status: 'candidate_local',
    roles: ['local_reasoning', 'local_coding', 'agent_execution', 'multimodal'],
    capabilities: ['reasoning', 'coding', 'vision', 'structured_output', 'tool_use'],
    deployment: ['self_hosted', 'hosted_api'],
    adapterRequired: true,
    licenseReviewRequired: true,
  }),
  freezeProfile({
    id: 'ollama',
    name: 'Ollama (local runtime)',
    products: ['Ollama local inference runtime'],
    status: 'candidate_local',
    roles: ['local_inference', 'private_inference', 'edge_reasoning'],
    capabilities: ['reasoning', 'coding', 'structured_output'],
    deployment: ['local_runtime', 'self_hosted', 'edge'],
    adapterRequired: true,
  }),
  freezeProfile({
    id: 'mistral',
    name: 'Mistral AI',
    products: ['Mistral models'],
    status: 'not_connected',
    roles: ['efficient_inference', 'coding', 'private_deployment'],
    capabilities: ['reasoning', 'coding', 'structured_output', 'tool_use'],
    deployment: ['self_hosted', 'hosted_api'],
    adapterRequired: true,
    licenseReviewRequired: true,
  }),
  freezeProfile({
    id: 'nvidia',
    name: 'NVIDIA',
    products: ['Nemotron', 'NVIDIA AI tooling'],
    status: 'candidate_infrastructure',
    roles: ['edge_inference', 'model_optimization', 'robotics_infrastructure'],
    capabilities: ['reasoning', 'vision', 'edge_inference', 'model_optimization'],
    deployment: ['self_hosted', 'edge'],
    adapterRequired: true,
    licenseReviewRequired: true,
  }),
  freezeProfile({
    id: 'cohere',
    name: 'Cohere',
    products: ['Command', 'Embed', 'Rerank'],
    status: 'not_connected',
    roles: ['enterprise_retrieval', 'embeddings', 'reranking'],
    capabilities: ['reasoning', 'embeddings', 'reranking', 'retrieval'],
    deployment: ['hosted_api', 'private_deployment'],
    adapterRequired: true,
  }),
  freezeProfile({
    id: 'xai',
    name: 'xAI',
    products: ['Grok'],
    status: 'not_connected',
    roles: ['independent_review', 'reasoning', 'research_assistance'],
    capabilities: ['reasoning', 'coding', 'research', 'structured_output'],
    deployment: ['hosted_api'],
    adapterRequired: true,
  }),
  freezeProfile({
    id: 'meta',
    name: 'Meta',
    products: ['Llama'],
    status: 'candidate_local',
    roles: ['local_reasoning', 'local_coding', 'private_inference'],
    capabilities: ['reasoning', 'coding', 'vision', 'structured_output', 'tool_use'],
    deployment: ['self_hosted', 'edge'],
    adapterRequired: true,
    licenseReviewRequired: true,
  }),
  freezeProfile({
    id: 'microsoft',
    name: 'Microsoft',
    products: ['Phi'],
    status: 'candidate_local',
    roles: ['small_model_inference', 'edge_reasoning', 'private_inference'],
    capabilities: ['reasoning', 'coding', 'structured_output', 'edge_inference'],
    deployment: ['self_hosted', 'edge'],
    adapterRequired: true,
    licenseReviewRequired: true,
  }),
  freezeProfile({
    id: 'moonshot',
    name: 'Moonshot AI',
    products: ['Kimi'],
    status: 'not_connected',
    roles: ['long_context_analysis', 'coding', 'reasoning'],
    capabilities: ['reasoning', 'coding', 'long_context', 'structured_output'],
    deployment: ['hosted_api'],
    adapterRequired: true,
  }),
]);

export function getProviderProfile(providerId) {
  return PROVIDER_PROFILES.find(profile => profile.id === providerId) ?? null;
}

/**
 * A registry profile alone is never sufficient to invoke a model.
 * The caller must provide a runtime connection record created by the
 * authenticated adapter manager after explicit owner setup and health checks.
 */
export function selectEligibleProviders({
  requiredCapabilities = [],
  requiredDeployment = null,
  connections = [],
  exclude = [],
} = {}) {
  if (!Array.isArray(requiredCapabilities) || !Array.isArray(connections) || !Array.isArray(exclude)) {
    throw new TypeError('PROVIDER_ROUTING_INPUT_INVALID');
  }

  const excluded = new Set(exclude);
  const active = new Map(connections
    .filter(connection => connection && connection.authenticated === true &&
      connection.health === 'healthy' && connection.enabled === true)
    .map(connection => [connection.providerId, connection]));

  return PROVIDER_PROFILES
    .filter(profile => {
      const connection = active.get(profile.id);
      if (!connection || excluded.has(profile.id)) return false;
      if (!requiredCapabilities.every(capability => profile.capabilities.includes(capability))) return false;
      if (requiredDeployment && !profile.deployment.includes(requiredDeployment)) return false;
      return true;
    })
    .map(profile => Object.freeze({
      providerId: profile.id,
      name: profile.name,
      capabilities: profile.capabilities,
      deployment: profile.deployment,
      connectionId: active.get(profile.id).connectionId ?? null,
    }));
}

/**
 * Readiness is capability-specific. This function does not authorize cutover.
 * Every gate must be independently evidenced before an external dependency is
 * marked replaceable; incident-critical capabilities require an independent
 * validation record as well.
 */
export const REPLACEMENT_GATES = Object.freeze([
  'functional_parity',
  'security_review',
  'privacy_review',
  'performance_slo',
  'cost_and_resource_budget',
  'failure_recovery',
  'data_portability',
  'license_and_ip_review',
  'independent_validation',
]);

export function evaluateReplacementReadiness(evidence = {}) {
  const missing = REPLACEMENT_GATES.filter(gate => evidence[gate]?.status !== 'PASS' ||
    typeof evidence[gate]?.evidenceRef !== 'string' || !evidence[gate].evidenceRef.trim());
  return Object.freeze({
    ready: missing.length === 0,
    status: missing.length === 0 ? 'READY_FOR_OWNER_REVIEW' : 'BLOCKED',
    missingGates: Object.freeze(missing),
    automaticCutoverAllowed: false,
  });
}
