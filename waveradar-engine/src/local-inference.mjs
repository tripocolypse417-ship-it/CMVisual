import { isIP } from 'node:net';

function localEndpoint(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('LOCAL_MODEL_ENDPOINT_INVALID'); }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const loopback = host === 'localhost' || host === '127.0.0.1' || host === '::1' || (isIP(host) === 4 && host.startsWith('127.'));
  if (url.protocol !== 'http:' || !loopback || url.username || url.password || url.search || url.hash) {
    throw new Error('LOCAL_MODEL_ENDPOINT_MUST_BE_LOOPBACK_HTTP');
  }
  url.pathname = '/v1/chat/completions';
  return url;
}

async function readBoundedBody(response, maxBytes) {
  const chunks = [];
  let total = 0;
  for await (const chunk of response.body ?? []) {
    const bytes = Buffer.from(chunk);
    total += bytes.length;
    if (total > maxBytes) throw new Error('LOCAL_MODEL_RESPONSE_TOO_LARGE');
    chunks.push(bytes);
  }
  return Buffer.concat(chunks, total).toString('utf8');
}

/** Calls only an explicitly configured loopback OpenAI-compatible inference server. */
export async function callLocalModel({ baseUrl, model, messages, timeoutMs = 120_000, fetchImpl = fetch }) {
  if (typeof model !== 'string' || !model.trim() || !Array.isArray(messages) || !messages.length) throw new Error('LOCAL_MODEL_REQUEST_INVALID');
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 10 * 60 * 1000) throw new Error('LOCAL_MODEL_TIMEOUT_INVALID');
  const endpoint = localEndpoint(baseUrl);
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, messages, stream: false, temperature: 0.1 }),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const text = await readBoundedBody(response, 2_000_000);
  if (!response.ok) throw new Error('LOCAL_MODEL_HTTP_' + response.status);
  let payload;
  try { payload = JSON.parse(text); } catch { throw new Error('LOCAL_MODEL_RESPONSE_NOT_JSON'); }
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) throw new Error('LOCAL_MODEL_CONTENT_MISSING');
  return { model, content, endpoint: endpoint.origin + endpoint.pathname };
}
