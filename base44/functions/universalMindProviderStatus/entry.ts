import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const PROVIDERS = Object.freeze([
  { id: 'openai', name: 'OpenAI API', secret: 'OPENAI_API_KEY', mode: 'hosted_api' },
  { id: 'openai', name: 'OpenAI', secret: 'OPENAI_API_KEY', mode: 'hosted_api' },
  { id: 'anthropic', name: 'Anthropic', secret: 'ANTHROPIC_API_KEY', mode: 'hosted_api' },
  { id: 'google', name: 'Google Gemini', secret: 'GOOGLE_AI_API_KEY', mode: 'hosted_api' },
  { id: 'perplexity', name: 'Perplexity', secret: 'PERPLEXITY_API_KEY', mode: 'hosted_api' },
  { id: 'deepseek', name: 'DeepSeek', secret: 'DEEPSEEK_API_KEY', mode: 'hosted_api' },
  { id: 'qwen', name: 'Qwen', secret: 'QWEN_API_KEY', mode: 'hosted_api_or_local' },
  { id: 'ollama', name: 'Ollama local runtime', secret: null, mode: 'local_runtime' },
  { id: 'mistral', name: 'Mistral AI', secret: 'MISTRAL_API_KEY', mode: 'hosted_api_or_local' },
  { id: 'nvidia', name: 'NVIDIA NIM', secret: 'NVIDIA_NIM_API_KEY', mode: 'hosted_api_or_local' },
  { id: 'cohere', name: 'Cohere', secret: 'COHERE_API_KEY', mode: 'hosted_api' },
  { id: 'xai', name: 'xAI', secret: 'XAI_API_KEY', mode: 'hosted_api' },
  { id: 'meta', name: 'Meta Llama', secret: null, mode: 'local_runtime' },
  { id: 'microsoft', name: 'Microsoft Phi', secret: null, mode: 'local_runtime' },
  { id: 'moonshot', name: 'Moonshot Kimi', secret: 'MOONSHOT_API_KEY', mode: 'hosted_api' },
]);

function ownerAllowed(user) {
  const ownerId = Deno.env.get('UNIVERSAL_MIND_OWNER_USER_ID');
  return Boolean(ownerId && user?.id && user.id === ownerId);
}

export default async function(req) {
  try {
    if (req.method !== 'GET') return Response.json({ error: 'Method not allowed' }, { status: 405 });
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(error => error?.status === 401 ? null : Promise.reject(error));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!ownerAllowed(user)) return Response.json({ error: 'Owner authorization required' }, { status: 403 });

    const providers = PROVIDERS.map(provider => {
      const credentialConfigured = Boolean(provider.secret && Deno.env.get(provider.secret));
      return {
        id: provider.id,
        name: provider.name,
        mode: provider.mode,
        credentialConfigured,
        connectionStatus: provider.mode === 'local_runtime'
          ? 'LOCAL_RUNTIME_REQUIRED'
          : credentialConfigured ? 'CREDENTIAL_PRESENT_NOT_VERIFIED' : 'CREDENTIAL_REQUIRED',
        liveHealth: 'NOT_TESTED',
        dispatchEnabled: false,
      };
    });
    const dispatchEnabled = Deno.env.get('UNIVERSAL_MIND_DISPATCH_ENABLED') === 'true';
    return Response.json({
      protocol: 'waveradar-provider-connection-v1',
      providers,
      providerCount: providers.length,
      authenticatedOwner: true,
      dispatchEnabled,
      auditRequired: true,
      note: 'Credential presence is not proof of a working connection. Provider dispatch remains gated by the explicit server switch, owner authorization, and a writable audit ledger. No provider request is made by this status endpoint.',
    }, { headers: { 'cache-control': 'no-store' } });
  } catch {
    return Response.json({ error: 'Provider status unavailable' }, { status: 500 });
  }
}
