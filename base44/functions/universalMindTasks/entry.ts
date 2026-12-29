import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const STATUSES = new Set(['OPEN','IN_PROGRESS','BLOCKED','DONE','CANCELLED']);
const PRIORITIES = new Set(['LOW','NORMAL','HIGH','CRITICAL']);
const AGENTS = new Set(['unassigned','openai','anthropic','google','perplexity','deepseek','qwen','mistral','nvidia','cohere','xai','meta','microsoft','moonshot']);

function ownerAllowed(user) {
  const ownerId = Deno.env.get('UNIVERSAL_MIND_OWNER_USER_ID');
  return Boolean(ownerId && user?.id && user.id === ownerId);
}
const fail = (error, status) => Response.json({ error }, { status, headers: { 'cache-control': 'no-store' } });

export default async function(req) {
  try {
    if (req.method !== 'POST') return fail('METHOD_NOT_ALLOWED', 405);
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(error => error?.status === 401 ? null : Promise.reject(error));
    if (!user) return fail('UNAUTHORIZED', 401);
    if (!ownerAllowed(user)) return fail('OWNER_AUTHORIZATION_REQUIRED', 403);
    const raw = await req.text();
    if (raw.length > 16000) return fail('REQUEST_TOO_LARGE', 413);
    let body;
    try { body = JSON.parse(raw); } catch { return fail('INVALID_JSON', 400); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return fail('INVALID_REQUEST', 400);

    if (body.action === 'list') {
      const limit = Number.isInteger(body.limit) ? Math.min(100, Math.max(1, body.limit)) : 100;
      const page = await base44.entities.UniversalMindTask.filter({ created_by_id: user.id }, { sort: '-updated_date', limit });
      return Response.json({ items: page.items || [], hasMore: Boolean(page.has_more), scope: 'OWNER_PRIVATE_CROSS_DEVICE' }, { headers: { 'cache-control': 'no-store' } });
    }
    if (body.action === 'create') {
      const task = body.task;
      if (!task || typeof task !== 'object' || Array.isArray(task)) return fail('TASK_REQUIRED', 400);
      if (typeof task.task_id !== 'string' || !/^[a-zA-Z0-9_-]{8,100}$/.test(task.task_id)) return fail('TASK_ID_INVALID', 400);
      if (typeof task.title !== 'string' || !task.title.trim() || task.title.length > 180) return fail('TITLE_INVALID', 400);
      if (typeof task.objective !== 'string' || !task.objective.trim() || task.objective.length > 8000) return fail('OBJECTIVE_INVALID', 400);
      const priority = task.priority || 'NORMAL';
      if (!PRIORITIES.has(priority)) return fail('PRIORITY_INVALID', 400);
      const assignedAgent = task.assigned_agent || 'unassigned';
      if (!AGENTS.has(assignedAgent)) return fail('AGENT_INVALID', 400);
      const criteria = Array.isArray(task.acceptance_criteria) ? task.acceptance_criteria : [];
      if (criteria.length > 20 || criteria.some(item => typeof item !== 'string' || item.length > 300)) return fail('ACCEPTANCE_CRITERIA_INVALID', 400);
      const item = await base44.entities.UniversalMindTask.create({
        task_id: task.task_id, title: task.title.trim(), objective: task.objective.trim(),
        status: 'OPEN', priority, assigned_agent: assignedAgent,
        acceptance_criteria_json: JSON.stringify(criteria), created_by_id: user.id,
      });
      return Response.json({ item, persisted: true, scope: 'OWNER_PRIVATE_CROSS_DEVICE' }, { status: 201, headers: { 'cache-control': 'no-store' } });
    }
    if (body.action === 'update') {
      if (typeof body.id !== 'string' || !body.id.trim() || body.id.length > 128) return fail('TASK_RECORD_ID_REQUIRED', 400);
      const existing = await base44.entities.UniversalMindTask.get(body.id).catch(error => error?.status === 404 ? null : Promise.reject(error));
      if (!existing || existing.created_by_id !== user.id) return fail('TASK_NOT_FOUND', 404);
      const patch = {};
      if (body.status !== undefined) {
        if (!STATUSES.has(body.status)) return fail('TASK_STATUS_INVALID', 400);
        patch.status = body.status;
      }
      if (body.assigned_agent !== undefined) {
        if (!AGENTS.has(body.assigned_agent)) return fail('TASK_AGENT_INVALID', 400);
        patch.assigned_agent = body.assigned_agent;
      }
      if (body.result_summary !== undefined) {
        if (typeof body.result_summary !== 'string' || body.result_summary.length > 8000) return fail('RESULT_SUMMARY_INVALID', 400);
        patch.result_summary = body.result_summary;
      }
      if (body.blocker !== undefined) {
        if (typeof body.blocker !== 'string' || body.blocker.length > 2000) return fail('BLOCKER_INVALID', 400);
        patch.blocker = body.blocker;
      }
      if (!Object.keys(patch).length) return fail('EMPTY_TASK_PATCH', 400);
      const item = await base44.entities.UniversalMindTask.update(body.id, patch);
      return Response.json({ item, persisted: true, scope: 'OWNER_PRIVATE_CROSS_DEVICE' }, { headers: { 'cache-control': 'no-store' } });
    }
    return fail('UNKNOWN_ACTION', 400);
  } catch {
    return fail('TASK_SERVICE_UNAVAILABLE', 503);
  }
}
