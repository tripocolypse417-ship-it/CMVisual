/**
 * Universal Mind portable orchestration kernel.
 * All infrastructure is injected; no provider, database, identity or runtime
 * is implicitly trusted. This module coordinates adapters but does not
 * implement authentication, durable storage, or operational authorization.
 */
import { createPortableEvent } from './universalMindPortableCore.js';

export const UNIVERSAL_MIND_KERNEL_VERSION = 'universal-mind-kernel-v1';
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const requiredMethod = (value, method, name) => {
  if (typeof value?.[method] !== 'function') throw new TypeError(`${name}_${method.toUpperCase()}_REQUIRED`);
};

function validateDependencies(d) {
  requiredMethod(d?.policy, 'evaluate', 'POLICY');
  requiredMethod(d?.capabilities, 'select', 'CAPABILITY_SELECTOR');
  requiredMethod(d?.executor, 'execute', 'EXECUTOR');
  requiredMethod(d?.verification, 'verify', 'INDEPENDENT_VERIFIER');
  requiredMethod(d?.events, 'append', 'EVENT_STORE');
  requiredMethod(d?.events, 'verify', 'EVENT_STORE');
  requiredMethod(d?.memory, 'remember', 'COLLECTIVE_MEMORY');
  requiredMethod(d?.checkpoints, 'save', 'CHECKPOINT_STORE');
  requiredMethod(d?.checkpoints, 'listIncomplete', 'CHECKPOINT_STORE');
  requiredMethod(d?.checkpoints, 'complete', 'CHECKPOINT_STORE');
  if (typeof d?.authorize !== 'function') throw new TypeError('OWNER_AUTHORIZER_REQUIRED');
}

function safeResult(value) {
  if (!object(value) || !['PASS', 'FAIL', 'BLOCKED', 'NOT_TESTED'].includes(value.status)) {
    throw new TypeError('INDEPENDENT_VERIFICATION_RESULT_INVALID');
  }
  if (!text(value.verifierId) || !text(value.method)) {
    throw new TypeError('INDEPENDENT_VERIFIER_ID_AND_METHOD_REQUIRED');
  }
  return Object.freeze({
    status: value.status,
    verifierId: value.verifierId.trim(),
    method: value.method.trim(),
    evidenceRefs: Object.freeze(Array.isArray(value.evidenceRefs) ? [...value.evidenceRefs] : []),
    findings: Object.freeze(Array.isArray(value.findings) ? [...value.findings] : []),
  });
}

/**
 * Goal -> Plan -> Policy Check -> Capability Selection -> Execution ->
 * Independent Verification -> Event Record -> Collective Memory -> Recovery.
 *
 * Policy must explicitly authorize dispatch. Model output remains a proposal;
 * the independent verifier decides whether it is verified for its declared
 * scope. This kernel never performs external operational actions itself.
 */
export function createUniversalMindKernel(dependencies) {
  validateDependencies(dependencies);
  const d = dependencies;

  async function record(event) {
    const normalized = createPortableEvent(event);
    return d.events.append(normalized);
  }

  async function run(goal, context = {}) {
    if (!object(goal) || !text(goal.goalId) || !text(goal.objective) ||
        !text(goal.actorPrincipalId) || !text(goal.workspaceId) || !text(goal.attemptId)) {
      throw new TypeError('GOAL_ID_ATTEMPT_OBJECTIVE_ACTOR_WORKSPACE_REQUIRED');
    }
    const startedAt = new Date().toISOString();
    const task = Object.freeze({
      taskId: goal.goalId.trim(),
      attemptId: goal.attemptId.trim(),
      objective: goal.objective.trim(),
      requiredCapabilities: Object.freeze(Array.isArray(goal.requiredCapabilities) ? [...goal.requiredCapabilities] : []),
      dataClass: goal.dataClass ?? 'project',
      riskLevel: goal.riskLevel ?? 'moderate',
      egressPolicy: goal.egressPolicy ?? 'owner_only',
      egressApprovalRef: goal.egressApprovalRef ?? null,
      operationalEligible: false,
    });
    const authorized = await d.authorize({
      actorPrincipalId: goal.actorPrincipalId,
      action: 'execute_goal',
      resource: { id: task.taskId, workspaceId: goal.workspaceId },
    });
    if (authorized !== true && authorized?.allowed !== true) throw new Error('OWNER_POLICY_GATE_BLOCKED');

    const plan = await d.policy.evaluate({ goal, task, context });
    if (!object(plan) || plan.status !== 'PASS' || plan.dispatchAuthorized !== true) {
      await record({
        eventId: `${task.taskId}:${task.attemptId}:policy-blocked`, eventType: 'goal.policy_blocked',
        actorPrincipalId: goal.actorPrincipalId, occurredAt: startedAt,
        aggregateType: 'goal', aggregateId: task.taskId,
        payload: { status: plan?.status ?? 'INVALID', reason: plan?.reason ?? 'POLICY_RESULT_INVALID' },
      });
      return Object.freeze({ status: 'BLOCKED', stage: 'POLICY_CHECK', reason: plan?.reason ?? 'POLICY_RESULT_INVALID' });
    }

    const selection = await d.capabilities.select({ goal, task, plan, context });
    if (!object(selection) || selection.status !== 'PASS' || !text(selection.adapterId)) {
      const reason = selection?.reason ?? 'NO_ELIGIBLE_CAPABILITY';
      await record({
        eventId: `${task.taskId}:${task.attemptId}:capability-blocked`,
        eventType: 'goal.capability_selection_blocked',
        actorPrincipalId: goal.actorPrincipalId,
        occurredAt: new Date().toISOString(),
        aggregateType: 'goal',
        aggregateId: task.taskId,
        payload: { status: selection?.status ?? 'INVALID', reason },
      });
      return Object.freeze({ status: 'BLOCKED', stage: 'CAPABILITY_SELECTION', reason });
    }

    const checkpoint = Object.freeze({
      checkpointId: `${task.taskId}:${task.attemptId}:execution`,
      goalId: task.taskId,
      attemptId: task.attemptId,
      stage: 'EXECUTION_READY',
      adapterId: selection.adapterId,
      createdAt: startedAt,
      state: 'INCOMPLETE',
    });
    await d.checkpoints.save(checkpoint);
    const proposal = await d.executor.execute({ goal, task, plan, selection, context });
    if (!object(proposal) || !text(proposal.output)) {
      throw new Error('EXECUTOR_PROPOSAL_INVALID');
    }

    const verification = safeResult(await d.verification.verify({
      goal, task, plan, selection, proposal,
      independenceRequired: true,
      operationalEligible: false,
    }));
    const finishedAt = new Date().toISOString();
    const event = await record({
      eventId: `${task.taskId}:${task.attemptId}:assessed`, eventType: 'goal.execution_assessed',
      actorPrincipalId: goal.actorPrincipalId, occurredAt: finishedAt,
      aggregateType: 'goal', aggregateId: task.taskId,
      payload: {
        planId: plan.planId ?? null,
        adapterId: selection.adapterId,
        proposalStatus: 'PROPOSED',
        verificationStatus: verification.status,
        verifierId: verification.verifierId,
        verificationMethod: verification.method,
        operationalEligible: false,
      },
      evidenceRefs: verification.evidenceRefs,
    });
    const memoryRecord = Object.freeze({
      memoryId: `${task.taskId}:${task.attemptId}:verification`,
      attemptId: task.attemptId,
      goalId: task.taskId,
      objective: task.objective,
      proposal: proposal.output,
      proposalStatus: 'PROPOSED',
      verification,
      eventSequence: event?.sequence ?? null,
      recordedAt: finishedAt,
      operationalEligible: false,
    });
    await d.memory.remember(memoryRecord);
    await d.checkpoints.complete(checkpoint.checkpointId, {
      completedAt: finishedAt, verificationStatus: verification.status,
    });
    return Object.freeze({
      status: verification.status,
      stage: 'COMPLETE',
      taskId: task.taskId,
      proposal: proposal.output,
      proposalStatus: 'PROPOSED',
      verification,
      operationalEligible: false,
      eventRecorded: true,
      collectiveMemoryRecorded: true,
    });
  }

  async function recover() {
    const pending = await d.checkpoints.listIncomplete();
    if (!Array.isArray(pending)) throw new TypeError('CHECKPOINT_LIST_INVALID');
    const eventIntegrity = await d.events.verify();
    const results = [];
    for (const item of pending) {
      if (!object(item) || !text(item.checkpointId) || !text(item.goalId)) {
        results.push(Object.freeze({ status: 'BLOCKED', reason: 'CHECKPOINT_INVALID' }));
        continue;
      }
      // Recovery is deliberately non-replaying: interrupted work is quarantined
      // for review. No model call or external side effect is repeated.
      results.push(Object.freeze({
        checkpointId: item.checkpointId,
        goalId: item.goalId,
        attemptId: item.attemptId ?? null,
        status: eventIntegrity?.valid === true ? 'RECOVERY_REVIEW_REQUIRED' : 'BLOCKED',
        reason: eventIntegrity?.valid === true ? 'INTERRUPTED_EXECUTION_NOT_REPLAYED' : 'EVENT_JOURNAL_INTEGRITY_FAILED',
      }));
    }
    return Object.freeze({
      status: eventIntegrity?.valid !== true ? 'BLOCKED' : pending.length > 0 ? 'REVIEW_REQUIRED' : 'PASS',
      eventIntegrity,
      pendingCount: pending.length,
      items: Object.freeze(results),
      automaticReplayPerformed: false,
    });
  }

  return Object.freeze({ version: UNIVERSAL_MIND_KERNEL_VERSION, run, recover });
}

/** Volatile test adapter only. Never use as production persistence. */
export function createInMemoryCheckpointStore(seed = []) {
  const rows = new Map(seed.map(row => [row.checkpointId, structuredClone(row)]));
  return Object.freeze({
    async save(row) {
      if (!object(row) || !text(row.checkpointId) || rows.has(row.checkpointId)) {
        throw new Error('CHECKPOINT_INVALID_OR_DUPLICATE');
      }
      rows.set(row.checkpointId, structuredClone(row));
    },
    async listIncomplete() {
      return [...rows.values()].filter(row => row.state !== 'COMPLETE').map(row => structuredClone(row));
    },
    async complete(id, result) {
      const row = rows.get(id);
      if (!row) throw new Error('CHECKPOINT_NOT_FOUND');
      rows.set(id, { ...row, state: 'COMPLETE', result: structuredClone(result) });
    },
  });
}
