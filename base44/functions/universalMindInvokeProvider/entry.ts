import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const PROVIDERS = Object.freeze({
  openai: { secret: 'OPENAI_API_KEY', endpoint: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4.1-mini', protocol: 'openai' },
  anthropic: { secret: 'ANTHROPIC_API_KEY', endpoint: 'https://api.anthropic.com/v1/messages', model: 'claude-3-5-haiku-latest', protocol: 'anthropic' },
  google: { secret: 'GOOGLE_AI_API_KEY', endpoint: 'https://generativelanguage.googleapis.com/v1beta/models', model: 'gemini-2.5-flash', protocol: 'google' },
  perplexity: { secret: 'PERPLEXITY_API_KEY', endpoint: 'https://api.perplexity.ai/chat/completions', model: 'sonar', protocol: 'openai' },
  deepseek: { secret: 'DEEPSEEK_API_KEY', endpoint: 'https://api.deepseek.com/chat/completions', model: 'deepseek-chat', protocol: 'openai' },
  qwen: { secret: 'QWEN_API_KEY', endpoint: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions', model: 'qwen-plus', protocol: 'openai' },
  mistral: { secret: 'MISTRAL_API_KEY', endpoint: 'https://api.mistral.ai/v1/chat/completions', model: 'mistral-small-latest', protocol: 'openai' },
  nvidia: { secret: 'NVIDIA_NIM_API_KEY', endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions', model: 'meta/llama-3.1-8b-instruct', protocol: 'openai' },
  cohere: { secret: 'COHERE_API_KEY', endpoint: 'https://api.cohere.com/v2/chat', model: 'command-r7b-12-2024', protocol: 'cohere' },
  xai: { secret: 'XAI_API_KEY', endpoint: 'https://api.x.ai/v1/chat/completions', model: 'grok-3-mini', protocol: 'openai' },
  moonshot: { secret: 'MOONSHOT_API_KEY', endpoint: 'https://api.moonshot.ai/v1/chat/completions', model: 'kimi-k2-turbo-preview', protocol: 'openai' },
});

const safeError = (providerId, status) => ({
  error: 'PROVIDER_REQUEST_FAILED',
  providerId,
  upstreamStatus: status,
  note: 'Upstream response body and credential details are intentionally withheld.',
});

function normalizeMessages(messages) {
  return messages.map(message => ({ role: message.role, content: message.content }));
}

async function invokeHosted(providerId, config, key, messages, maxTokens, signal) {
  const commonHeaders = { 'content-type': 'application/json', authorization: `Bearer ${key}` };
  let url = config.endpoint;
  let headers = commonHeaders;
  let body;

  if (config.protocol === 'anthropic') {
    headers = { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' };
    const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n');
    body = { model: config.model, max_tokens: maxTokens, messages: normalizeMessages(messages.filter(m => m.role !== 'system')) };
    if (system) body.system = system;
  } else if (config.protocol === 'google') {
    url = `${config.endpoint}/${config.model}:generateContent?key=${encodeURIComponent(key)}`;
    headers = { 'content-type': 'application/json' };
    const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n');
    body = {
      contents: messages.filter(m => m.role !== 'system').map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      })),
      generationConfig: { maxOutputTokens: maxTokens },
    };
    if (system) body.systemInstruction = { parts: [{ text: system }] };
  } else if (config.protocol === 'cohere') {
    body = {
      model: config.model,
      max_tokens: maxTokens,
      messages: messages.map(m => ({ role: m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user', content: m.content })),
    };
  } else {
    body = { model: config.model, messages: normalizeMessages(messages), max_tokens: maxTokens };
  }

  const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal });
  if (!response.ok) return { ok: false, status: response.status };
  const data = await response.json();
  let output = '';
  let model = config.model;
  let usage = null;
  if (config.protocol === 'anthropic') {
    output = (data.content || []).filter(x => x.type === 'text').map(x => x.text).join('\n');
    model = data.model || model;
    usage = data.usage || null;
  } else if (config.protocol === 'google') {
    output = (data.candidates?.[0]?.content?.parts || []).map(x => x.text || '').join('\n');
    model = data.modelVersion || model;
    usage = data.usageMetadata || null;
  } else if (config.protocol === 'cohere') {
    output = (data.message?.content || []).map(x => x.text || '').join('\n');
    model = data.model || model;
    usage = data.usage || null;
  } else {
    output = data.choices?.[0]?.message?.content || '';
    model = data.model || model;
    usage = data.usage || null;
  }
  if (typeof output !== 'string' || !output.trim()) return { ok: false, status: 502 };
  return { ok: true, output: output.slice(0, 50000), model, usage };
}

export default async function(req) {
  const cors = { 'access-control-allow-origin': 'null', 'vary': 'origin' };
  try {
    if (req.method !== 'POST') return Response.json({ error: 'METHOD_NOT_ALLOWED' }, { status: 405, headers: cors });
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'UNAUTHORIZED' }, { status: 401, headers: cors });

    const raw = await req.text();
    if (raw.length > 24000) return Response.json({ error: 'REQUEST_TOO_LARGE' }, { status: 413, headers: cors });
    let body;
    try { body = JSON.parse(raw); } catch { return Response.json({ error: 'INVALID_JSON' }, { status: 400, headers: cors }); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return Response.json({ error: 'INVALID_REQUEST' }, { status: 400, headers: cors });

    const providerId = typeof body.providerId === 'string' ? body.providerId : '';
    const config = PROVIDERS[providerId];
    if (!config) return Response.json({ error: 'PROVIDER_NOT_SUPPORTED_BY_HOSTED_GATEWAY' }, { status: 400, headers: cors });
    if (body.dataClass !== 'public' || body.egressApproval !== 'PUBLIC_DATA_ONLY' || body.ownerAttestsPublicOnly !== true) {
      return Response.json({ error: 'EGRESS_BLOCKED_PUBLIC_DATA_ONLY', dispatchEnabled: false }, { status: 403, headers: cors });
    }
    if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 20 ||
      body.messages.some(m => !m || !['system', 'user', 'assistant'].includes(m.role) ||
        typeof m.content !== 'string' || !m.content.trim() || m.content.length > 8000)) {
      return Response.json({ error: 'MESSAGES_INVALID' }, { status: 400, headers: cors });
    }
    const maxTokens = Number.isInteger(body.maxOutputTokens) ? Math.min(Math.max(body.maxOutputTokens, 64), 2048) : 512;
    const key = Deno.env.get(config.secret);
    if (!key) return Response.json({ error: 'PROVIDER_CREDENTIAL_REQUIRED', providerId }, { status: 424, headers: cors });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const result = await invokeHosted(providerId, config, key, body.messages, maxTokens, controller.signal);
      if (!result.ok) return Response.json(safeError(providerId, result.status), { status: 502, headers: cors });
      return Response.json({
        protocol: 'waveradar-provider-gateway-v1',
        providerId,
        modelId: result.model,
        output: result.output,
        usage: result.usage,
        evidenceClass: 'PROPOSED',
        requiresVerification: true,
        dataClass: 'public',
        dispatchedAt: new Date().toISOString(),
      }, { headers: cors });
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    const aborted = error?.name === 'AbortError';
    return Response.json({ error: aborted ? 'PROVIDER_TIMEOUT' : 'GATEWAY_FAILURE' }, { status: aborted ? 504 : 500, headers: cors });
  }
}
