import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { normalizeMemoryStatus, validateMemoryInput } from '../../shared/universalMindMemoryPolicy.js';

function ownerAllowed(user) {
  const ownerId = Deno.env.get('UNIVERSAL_MIND_OWNER_USER_ID');
  return Boolean(ownerId && user?.id && user.id === ownerId);
}

export default async function(req) {
  try {
    if (req.method !== 'POST') return Response.json({ error: 'METHOD_NOT_ALLOWED' }, { status: 405 });
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(error => error?.status === 401 ? null : Promise.reject(error));
    if (!user) return Response.json({ error: 'UNAUTHORIZED' }, { status: 401 });
    if (!ownerAllowed(user)) return Response.json({ error: 'OWNER_AUTHORIZATION_REQUIRED' }, { status: 403 });

    const rawBody = await req.text();
    if (rawBody.length > 20000) return Response.json({ error: 'REQUEST_TOO_LARGE' }, { status: 413 });
    let body;
    try { body = rawBody ? JSON.parse(rawBody) : {}; } catch {
      return Response.json({ error: 'INVALID_JSON' }, { status: 400 });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return Response.json({ error: 'INVALID_REQUEST' }, { status: 400 });
    }
    const action = typeof body.action === 'string' ? body.action : 'list';

    if (action === 'list') {
      const limit = Number.isInteger(body.limit) ? Math.min(100, Math.max(1, body.limit)) : 50;
      const query = { created_by_id: user.id, status: normalizeMemoryStatus(body.status) };
      if (body.memoryType) {
        const checked = validateMemoryInput({
          title: 'filter', content: 'filter', memory_type: body.memoryType, classification: 'INTERNAL',
        });
        if (!checked.ok) return Response.json({ error: 'INVALID_MEMORY_TYPE' }, { status: 400 });
        query.memory_type = body.memoryType;
      }
      const options = { sort: '-updated_date', limit };
      if (typeof body.cursor === 'string' && body.cursor.length <= 500) options.cursor = body.cursor;
      const page = await base44.entities.UniversalMindMemory.filter(query, options);
      return Response.json({
        items: page.items || [],
        nextCursor: page.next_cursor || null,
        hasMore: Boolean(page.has_more),
        scope: 'OWNER_PRIVATE_WORKSPACE',
        egressPolicy: 'LOCAL_ONLY',
      });
    }

    if (action === 'create') {
      const checked = validateMemoryInput(body.memory);
      if (!checked.ok) return Response.json({ error: 'INVALID_MEMORY', details: checked.errors }, { status: 400 });
      const record = await base44.entities.UniversalMindMemory.create({
        ...checked.value,
        created_by_id: user.id,
        classification: checked.value.classification || 'INTERNAL',
        egress_policy: 'LOCAL_ONLY',
        status: 'ACTIVE',
        schema_version: '1.0',
      });
      return Response.json({ item: record, persisted: true, egressPolicy: 'LOCAL_ONLY' }, { status: 201 });
    }

    if (['update', 'archive', 'restore'].includes(action)) {
      if (typeof body.id !== 'string' || !body.id.trim() || body.id.length > 128) {
        return Response.json({ error: 'MEMORY_ID_REQUIRED' }, { status: 400 });
      }
      const existing = await base44.entities.UniversalMindMemory.get(body.id)
        .catch(error => error?.status === 404 ? null : Promise.reject(error));
      if (!existing || existing.created_by_id !== user.id) return Response.json({ error: 'MEMORY_NOT_FOUND' }, { status: 404 });

      let patch;
      if (action === 'archive') patch = { status: 'ARCHIVED' };
      else if (action === 'restore') patch = { status: 'ACTIVE' };
      else {
        const checked = validateMemoryInput(body.patch, { partial: true });
        if (!checked.ok) return Response.json({ error: 'INVALID_MEMORY_PATCH', details: checked.errors }, { status: 400 });
        patch = checked.value;
        if (!Object.keys(patch).length) return Response.json({ error: 'EMPTY_MEMORY_PATCH' }, { status: 400 });
      }
      const item = await base44.entities.UniversalMindMemory.update(body.id, patch);
      return Response.json({ item, persisted: true, egressPolicy: 'LOCAL_ONLY' });
    }
    return Response.json({ error: 'UNKNOWN_ACTION' }, { status: 400 });
  } catch {
    return Response.json({ error: 'UNIVERSAL_MIND_MEMORY_OPERATION_FAILED' }, { status: 500 });
  }
}
