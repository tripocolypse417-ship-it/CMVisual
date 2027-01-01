import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const PROVIDERS = Object.freeze({
  openai: { secret: 'OPENAI_API_KEY', endpoint: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4.1-mini', protocol: 'openai' },
  anthropic: { secret: 'ANTHROPIC_API_KEY', endpoint: 'https://api.anthropic.com/v1/messages', model: 'claude-sonnet-4-6', protocol: 'anthropic' },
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

const MAX_REQUEST_BYTES = 24000;
const MAX_MESSAGES = 20;
const MAX_MESSAGE_CHARS = 8000;
const MAX_OUTPUT_TOKENS = 1024;
const MAX_DAILY_CALLS = 6;
const MAX_DAILY_OUTPUT_TOKENS = 4096;

function jsonError(error, status) {
  return Response.json({ error }, { status, headers: { 'cache-control': 'no-store' } });
}

function ownerAllowed(user) {
  const ownerId = Deno.env.get('UNIVERSAL_MIND_OWNER_USER_ID');
  return Boolean(ownerId && user?.id && user.id === ownerId);
}

function normalizeMessages(messages) {
  return messages.map(message => ({ role: message.role, content: message.content }));
}

async function digest(value) {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

async function invokeHosted(config, key, messages, maxTokens, signal) {
  let url = config.endpoint;
  let headers = { 'content-type': 'application/json', authorization: `Bearer ${key}` };
  let body;
  if (config.protocol === 'anthropic') {
    headers = { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2026-10-21' };
    const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n');
    body = { model: config.model, max_tokens: maxTokens, messages: normalizeMessages(messages.filter(m => m.role !== 'system')) };
    if (system) body.system = system;
    const workspaceId = Deno.env.get('ANTHROPIC_WORKSPACE_ID');
    if (workspaceId) headers['anthropic-workspace-id'] = workspaceId;
  } else if (config.protocol === 'google') {
    url = `${config.endpoint}/${config.model}:generateContent`;
    headers = { 'content-type': 'application/json', 'x-goog-api-key': key };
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
      messages: messages.map(m => ({ role: m.role, content: m.content })),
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
    output = (data.content || []).filter(item => item.type === 'text').map(item => item.text).join('\n');
    model = data.model || model;
    usage = data.usage || null;
  } else if (config.protocol === 'google') {
    output = (data.candidates?.[0]?.content?.parts || []).map(item => item.text || '').join('\n');
    model = data.modelVersion || model;
    usage = data.usageMetadata || null;
  } else if (config.protocol === 'cohere') {
    output = (data.message?.content || []).map(item => item.text || '').join('\n');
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
  try {
    if (req.method !== 'POST') return jsonError('METHOD_NOT_ALLOWED', 405);
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(error => error?.status === 401 ? null : Promise.reject(error));
    if (!user) return jsonError('UNAUTHORIZED', 401);
    if (!ownerAllowed(user)) return jsonError('OWNER_AUTHORIZATION_REQUIRED', 403);
    if (Deno.env.get('UNIVERSAL_MIND_DISPATCH_ENABLED') !== 'true') {
      return jsonError('DISPATCH_DISABLED_BY_DEFAULT', 423);
    }

    const raw = await req.text();
    if (raw.length > MAX_REQUEST_BYTES) return jsonError('REQUEST_TOO_LARGE', 413);
    let body;
    try { body = JSON.parse(raw); } catch { return jsonError('INVALID_JSON', 400); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return jsonError('INVALID_REQUEST', 400);
    const allowedKeys = new Set(['providerId', 'dataClass', 'egressApproval', 'ownerAttestsPublicOnly', 'messages', 'maxOutputTokens', 'requestId']);
    if (Object.keys(body).some(key => !allowedKeys.has(key))) return jsonError('UNSUPPORTED_REQUEST_FIELD', 400);

    const providerId = typeof body.providerId === 'string' ? body.providerId : '';
    const config = PROVIDERS[providerId];
    if (!config) return jsonError('PROVIDER_NOT_SUPPORTED_BY_HOSTED_GATEWAY', 400);
    if (body.dataClass !== 'public' || body.egressApproval !== 'PUBLIC_DATA_ONLY' || body.ownerAttestsPublicOnly !== true) {
      return jsonError('EGRESS_BLOCKED_PUBLIC_DATA_ONLY', 403);
    }
    if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > MAX_MESSAGES ||
      body.messages.some(message => !message || !['system', 'user', 'assistant'].includes(message.role) ||
        typeof message.content !== 'string' || !message.content.trim() || message.content.length > MAX_MESSAGE_CHARS)) {
      return jsonError('MESSAGES_INVALID', 400);
    }
    if (!body.messages.some(message => message.role === 'user')) return jsonError('USER_MESSAGE_REQUIRED', 400);
    const maxTokens = Number.isInteger(body.maxOutputTokens) ? Math.min(Math.max(body.maxOutputTokens, 64), MAX_OUTPUT_TOKENS) : 512;
    const requestId = typeof body.requestId === 'string' && /^[a-zA-Z0-9_-]{12,80}$/.test(body.requestId)
      ? body.requestId : crypto.randomUUID();
    const key = Deno.env.get(config.secret);
    if (!key) return jsonError('PROVIDER_CREDENTIAL_REQUIRED', 424);

    // The audit entity is required: no provider request is sent if a durable
    // owner-scoped audit record cannot be created.
    const audit = await base44.entities.UniversalMindDispatchAudit.create({
      created_by_id: user.id,
      request_id: requestId,
      provider_id: providerId,
      model_id: config.model,
      status: 'PENDING',
      requested_output_tokens: maxTokens,
      request_digest: await digest(raw),
    });
    const utcDayStart = new Date();
    utcDayStart.setUTCHours(0, 0, 0, 0);
    const usagePage = await base44.entities.UniversalMindDispatchAudit.filter({
      created_by_id: user.id,
      created_date: { $gte: utcDayStart.toISOString() },
    }, { limit: 100, sort: '-created_date' });
    const dailyRows = usagePage.items || [];
    const callsToday = dailyRows.filter(row => row.status !== 'REJECTED').length;
    const tokensToday = dailyRows.reduce((sum, row) => sum + (Number(row.requested_output_tokens) || 0), 0);
    if (callsToday > MAX_DAILY_CALLS || tokensToday > MAX_DAILY_OUTPUT_TOKENS) {
      await base44.entities.UniversalMindDispatchAudit.update(audit.id, { status: 'REJECTED', response_status: 429 });
      return jsonError('DAILY_DISPATCH_BUDGET_EXCEEDED', 429);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const result = await invokeHosted(config, key, body.messages, maxTokens, controller.signal);
      if (!result.ok) {
        await base44.entities.UniversalMindDispatchAudit.update(audit.id, { status: 'UPSTREAM_FAILED', response_status: result.status });
        return jsonError('PROVIDER_REQUEST_FAILED', 502);
      }
      const resultDigest = await digest(result.output);
      await base44.entities.UniversalMindDispatchAudit.update(audit.id, {
        status: 'RESPONSE_RECEIVED',
        response_status: 200,
        result_digest: resultDigest,
        returned_model_id: result.model,
        actual_usage_json: JSON.stringify(result.usage || {}),
      });
      return Response.json({
        protocol: 'waveradar-provider-gateway-v1',
        requestId,
        providerId,
        modelId: result.model,
        output: result.output,
        usage: result.usage,
        evidenceClass: 'PROPOSED',
        requiresVerification: true,
        dataClass: 'public',
        dispatchedAt: new Date().toISOString(),
      }, { headers: { 'cache-control': 'no-store' } });
    } catch (error) {
      const aborted = error?.name === 'AbortError';
      await base44.entities.UniversalMindDispatchAudit.update(audit.id, {
        status: aborted ? 'TIMEOUT' : 'GATEWAY_FAILED',
        response_status: aborted ? 504 : 500,
      }).catch(() => null);
      return jsonError(aborted ? 'PROVIDER_TIMEOUT' : 'GATEWAY_FAILURE', aborted ? 504 : 500);
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return jsonError('GATEWAY_FAILURE_OR_AUDIT_UNAVAILABLE', 503);
  }
}
