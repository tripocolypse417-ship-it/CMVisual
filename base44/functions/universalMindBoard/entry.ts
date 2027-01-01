import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const OWNER_CHANNELS = new Set(['general','architecture','engineering','research','code-review','evidence','decisions','tasks','approvals','handoffs']);
const MESSAGE_KINDS = new Set(['discussion','task','task_result','review','evidence','decision','approval_request','approval_decision','handoff','system_event']);
const PROTOCOL = 'waveradar-universal-mind-v1';

function ownerAllowed(user) {
  const ownerId = Deno.env.get('UNIVERSAL_MIND_OWNER_USER_ID');
  return Boolean(ownerId && user?.id && user.id === ownerId);
}
function errorResponse(error, status) {
  return Response.json({ error }, { status, headers: { 'cache-control': 'no-store' } });
}

export default async function(req) {
  try {
    if (req.method !== 'POST') return errorResponse('METHOD_NOT_ALLOWED', 405);
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(error => error?.status === 401 ? null : Promise.reject(error));
    if (!user) return errorResponse('UNAUTHORIZED', 401);
    if (!ownerAllowed(user)) return errorResponse('OWNER_AUTHORIZATION_REQUIRED', 403);
    const raw = await req.text();
    if (raw.length > 26000) return errorResponse('REQUEST_TOO_LARGE', 413);
    let body;
    try { body = JSON.parse(raw); } catch { return errorResponse('INVALID_JSON', 400); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return errorResponse('INVALID_REQUEST', 400);

    if (body.action === 'list') {
      const query = { created_by_id: user.id, protocol: PROTOCOL };
      if (typeof body.channel === 'string' && OWNER_CHANNELS.has(body.channel)) query.channel = body.channel;
      const limit = Number.isInteger(body.limit) ? Math.min(100, Math.max(1, body.limit)) : 100;
      const page = await base44.entities.UniversalMindBoardMessage.filter(query, { sort: '-created_date', limit });
      return Response.json({ items: page.items || [], hasMore: Boolean(page.has_more), scope: 'OWNER_PRIVATE_CROSS_DEVICE' }, { headers: { 'cache-control': 'no-store' } });
    }

    if (body.action === 'create') {
      const message = body.message;
      if (!message || typeof message !== 'object' || Array.isArray(message)) return errorResponse('MESSAGE_REQUIRED', 400);
      if (typeof message.message_id !== 'string' || !/^[a-zA-Z0-9_-]{8,100}$/.test(message.message_id)) return errorResponse('MESSAGE_ID_INVALID', 400);
      if (message.protocol !== PROTOCOL) return errorResponse('PROTOCOL_INVALID', 400);
      if (!OWNER_CHANNELS.has(message.channel)) return errorResponse('CHANNEL_INVALID', 400);
      if (!MESSAGE_KINDS.has(message.kind)) return errorResponse('MESSAGE_KIND_INVALID', 400);
      if (typeof message.body !== 'string' || !message.body.trim() || message.body.length > 20000) return errorResponse('BODY_INVALID', 400);
      if (!['project','restricted'].includes(message.sensitivity)) return errorResponse('SENSITIVITY_INVALID', 400);
      const sourceRefs = Array.isArray(message.source_refs) ? message.source_refs : [];
      if (sourceRefs.length > 20 || sourceRefs.some(ref => !ref || typeof ref !== 'object' || typeof ref.kind !== 'string' || typeof ref.id !== 'string' || ref.kind.length > 80 || ref.id.length > 500)) return errorResponse('SOURCE_REFS_INVALID', 400);
      const record = await base44.entities.UniversalMindBoardMessage.create({
        message_id: message.message_id,
        protocol: PROTOCOL,
        channel: message.channel,
        kind: message.kind,
        body: message.body.trim(),
        sensitivity: message.sensitivity,
        actor_id: user.id,
        actor_type: 'human',
        source_refs_json: JSON.stringify(sourceRefs),
        created_by_id: user.id,
      });
      return Response.json({ item: record, persisted: true, scope: 'OWNER_PRIVATE_CROSS_DEVICE' }, { status: 201, headers: { 'cache-control': 'no-store' } });
    }
    return errorResponse('UNKNOWN_ACTION', 400);
  } catch {
    return errorResponse('BOARD_SERVICE_UNAVAILABLE', 503);
  }
}
