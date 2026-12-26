import { digestObject } from './engine.mjs';

function extractSections(markdown) {
  const sections = {};
  let current = null;
  for (const line of String(markdown ?? '').split(/\r?\n/)) {
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading) { current = heading[1]; sections[current] = []; continue; }
    if (current) sections[current].push(line);
  }
  return Object.fromEntries(Object.entries(sections).map(([key, lines]) => [key, lines.join('\n').trim()]));
}

/** Build a deterministic handoff packet; this does not invoke or trust a model provider. */
export function buildAgentDispatchPacket({ report, taskId, promptsMarkdown }) {
  if (!report || report.operational_eligible !== false || !Array.isArray(report.development_queue)) return { status: 'BLOCKED', reason: 'PROJECT_REPORT_INVALID_OR_UNBOUNDED' };
  const task = report.development_queue.find(item => item.task_id === taskId);
  if (!task) return { status: 'BLOCKED', reason: 'TASK_NOT_FOUND' };
  if (task.status !== 'READY_FOR_AGENT') return { status: 'BLOCKED', reason: 'TASK_NOT_READY:' + task.status };
  if (!/^[a-f0-9]{40}$/i.test(task.scope?.base_commit ?? '') || !Array.isArray(task.scope?.allowed_paths) || !task.scope.allowed_paths.length || task.scope.allowed_paths.some(path => typeof path !== 'string' || !path || path.startsWith('/') || path.includes('\\') || path.split('/').includes('..'))) return { status: 'BLOCKED', reason: 'TASK_SCOPE_OR_BASE_COMMIT_INVALID' };
  if (!Array.isArray(task.acceptance_criteria) || !task.acceptance_criteria.length) return { status: 'BLOCKED', reason: 'ACCEPTANCE_CRITERIA_MISSING' };
  const requiredForbidden = ['MERGE','DEPLOY','SUBMIT','PURCHASE','DELETE_SOURCE_EVIDENCE','PROMOTE_EVIDENCE','CONTROL_PHYSICAL_EQUIPMENT'];
  if (!Array.isArray(task.forbidden_actions) || requiredForbidden.some(action => !task.forbidden_actions.includes(action))) return { status: 'BLOCKED', reason: 'MANDATORY_SAFETY_PROHIBITIONS_MISSING' };
  const sections = extractSections(promptsMarkdown);
  const shared = sections['Shared instructions for every role'];
  const rolePrompt = sections[task.assigned_role];
  if (!shared || !rolePrompt) return { status: 'BLOCKED', reason: 'ROLE_PROMPT_MISSING' };
  const packet = {
    protocol: 'waveradar-agent-dispatch-v1',
    engine_version: report.engine_version ?? 'unknown',
    task_id: task.task_id,
    base_commit: task.scope.base_commit,
    assigned_role: task.assigned_role,
    task,
    shared_instructions: shared,
    role_instructions: rolePrompt,
    non_negotiable_controls: {
      evidence_classes_must_not_be_upgraded: true,
      simulated_data_is_not_field_evidence: true,
      actual_changed_files_must_match_signed_authoritative_diff: true,
      tests_must_be_bound_to_exact_head_commit: true,
      independent_reviewer_must_be_a_distinct_trusted_identity: true,
      merge_authorized: false,
      deploy_authorized: false,
      evidence_promotion_authorized: false,
      physical_equipment_control_authorized: false
    }
  };
  return { status: 'READY_TO_DISPATCH', packet, packet_sha256: digestObject(packet) };
}
