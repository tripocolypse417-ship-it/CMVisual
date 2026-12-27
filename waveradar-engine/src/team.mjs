import { digestObject } from './engine.mjs';
import { buildAgentDispatchPacket } from './dispatch.mjs';

/**
 * Build a deterministic, dependency-respecting handoff plan for all currently
 * eligible specialist tasks. This creates work packets; it does not run workers.
 */
export function buildAgentTeamPlan({ report, promptsMarkdown }) {
  if (!report || report.operational_eligible !== false || !Array.isArray(report.development_queue)) {
    return { status: 'BLOCKED', reason: 'PROJECT_REPORT_INVALID_OR_UNBOUNDED' };
  }
  const tasks = [...report.development_queue].sort((a, b) => a.task_id.localeCompare(b.task_id));
  const ready = tasks.filter(task => task.status === 'READY_FOR_AGENT');
  const blocked = tasks.filter(task => task.status !== 'READY_FOR_AGENT').map(task => ({
    task_id: task.task_id,
    assigned_role: task.assigned_role,
    status: task.status,
    blocked_by: task.blocked_by ?? []
  }));
  const packets = [];
  const errors = [];
  for (const task of ready) {
    const built = buildAgentDispatchPacket({ report, taskId: task.task_id, promptsMarkdown });
    if (built.status !== 'READY_TO_DISPATCH') {
      errors.push({ task_id: task.task_id, reason: built.reason });
      continue;
    }
    packets.push({
      task_id: task.task_id,
      assigned_role: task.assigned_role,
      base_commit: task.scope.base_commit,
      packet_sha256: built.packet_sha256,
      packet: built.packet
    });
  }
  if (errors.length) return {
    status: 'BLOCKED',
    reason: 'ONE_OR_MORE_READY_TASKS_FAILED_DISPATCH_PREFLIGHT',
    errors,
    blocked,
    operational_eligible: false,
    execution_started: false
  };
  const byRole = {};
  for (const packet of packets) {
    byRole[packet.assigned_role] ??= [];
    byRole[packet.assigned_role].push(packet.task_id);
  }
  const plan = {
    protocol: 'waveradar-agent-team-plan-v1',
    generated_from_report_digest: report.report_digest ?? null,
    base_commit_set: [...new Set(packets.map(packet => packet.base_commit))].sort(),
    status: packets.length ? 'READY_TO_DISPATCH' : 'NO_READY_TASKS',
    summary: {
      eligible_tasks: packets.length,
      blocked_tasks: blocked.length,
      specialist_roles: Object.keys(byRole).length
    },
    by_role: byRole,
    packets,
    blocked,
    controls: {
      execution_started: false,
      external_provider_required: false,
      merge_authorized: false,
      deploy_authorized: false,
      evidence_promotion_authorized: false,
      physical_equipment_control_authorized: false
    }
  };
  return { ...plan, plan_sha256: digestObject(plan) };
}
