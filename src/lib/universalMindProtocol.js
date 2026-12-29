/**
 * Universal Mind shared-message protocol.
 *
 * This is a provider-neutral contract layer. It does not persist messages,
 * authenticate providers, or grant external actions. Those responsibilities
 * belong to the future authenticated journal/API adapters.
 */

export const UNIVERSAL_MIND_PROTOCOL = 'waveradar-universal-mind-v1';

export const CHANNELS = Object.freeze([
  'general',
  'architecture',
  'engineering',
  'research',
  'code-review',
  'evidence',
  'decisions',
  'tasks',
  'approvals',
  'handoffs',
]);

export const MESSAGE_KINDS = Object.freeze([
  'discussion',
  'task',
  'task_result',
  'review',
  'evidence',
  'decision',
  'approval_request',
  'approval_decision',
  'handoff',
  'system_event',
]);

export const ACTOR_TYPES = Object.freeze(['human', 'agent', 'system']);
export const EVIDENCE_CLASSES = Object.freeze([
  'THEORETICAL',
  'PROPOSED',
  'SIMULATED',
  'MEASURED',
  'INTERNALLY_CHARACTERIZED',
  'INDEPENDENTLY_VALIDATED',
]);
export const TEST_STATUSES = Object.freeze([
  'PASS',
  'FAIL',
  'BLOCKED',
  'NOT_TESTED',
  'NOT_APPLICABLE',
]);
export const SENSITIVITY_LEVELS = Object.freeze(['project', 'restricted']);

export const PROTECTED_ACTIONS = Object.freeze([
  'merge',
  'deploy',
  'submit',
  'purchase',
  'delete_source_evidence',
  'delete_project_data',
  'change_protected_rule',
  'control_physical_equipment',
  'access_secret',
  'rotate_signing_key',
]);

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = value => typeof value === 'string' && value.trim().length > 0;
const isIsoDate = value => isText(value) && !Number.isNaN(Date.parse(value)) && /^\d{4}-\d{2}-\d{2}T/.test(value);

export function validateMessageEnvelope(message) {
  const errors = [];
  if (!isRecord(message)) return ['MESSAGE_MUST_BE_OBJECT'];
  if (message.protocol !== UNIVERSAL_MIND_PROTOCOL) errors.push('PROTOCOL_VERSION_INVALID');
  if (!isText(message.message_id)) errors.push('MESSAGE_ID_REQUIRED');
  if (!isRecord(message.actor)) errors.push('ACTOR_REQUIRED');
  else {
    if (!isText(message.actor.actor_id)) errors.push('ACTOR_ID_REQUIRED');
    if (!ACTOR_TYPES.includes(message.actor.actor_type)) errors.push('ACTOR_TYPE_INVALID');
    if (message.actor.actor_type === 'agent' && !isText(message.actor.provider)) errors.push('AGENT_PROVIDER_REQUIRED');
  }
  if (!CHANNELS.includes(message.channel)) errors.push('CHANNEL_INVALID');
  if (!MESSAGE_KINDS.includes(message.kind)) errors.push('MESSAGE_KIND_INVALID');
  if (!isIsoDate(message.created_at)) errors.push('CREATED_AT_MUST_BE_ISO8601');
  if (!isText(message.body)) errors.push('MESSAGE_BODY_REQUIRED');
  else if (message.body.length > 20000) errors.push('MESSAGE_BODY_TOO_LARGE');
  if (!Array.isArray(message.source_refs)) errors.push('SOURCE_REFS_MUST_BE_ARRAY');
  else if (message.source_refs.some(ref => !isRecord(ref) || !isText(ref.kind) || !isText(ref.id))) {
    errors.push('SOURCE_REF_INVALID');
  }
  if (!SENSITIVITY_LEVELS.includes(message.sensitivity)) errors.push('SENSITIVITY_INVALID');
  if (message.evidence_class != null && !EVIDENCE_CLASSES.includes(message.evidence_class)) {
    errors.push('EVIDENCE_CLASS_INVALID');
  }
  if (message.test_status != null && !TEST_STATUSES.includes(message.test_status)) {
    errors.push('TEST_STATUS_INVALID');
  }
  if (message.kind === 'approval_decision' && message.actor?.actor_type !== 'human') {
    errors.push('ONLY_HUMAN_MAY_RECORD_APPROVAL_DECISION');
  }
  if (message.kind === 'approval_decision' && message.actor?.actor_id !== 'owner') {
    errors.push('OWNER_IDENTITY_REQUIRED_FOR_APPROVAL_DECISION');
  }
  return errors;
}

export function createMessageEnvelope(input) {
  const message = {
    protocol: UNIVERSAL_MIND_PROTOCOL,
    message_id: input?.message_id,
    actor: input?.actor,
    channel: input?.channel,
    kind: input?.kind,
    created_at: input?.created_at,
    body: input?.body,
    source_refs: Array.isArray(input?.source_refs) ? input.source_refs.map(ref => ({ ...ref })) : input?.source_refs,
    sensitivity: input?.sensitivity ?? 'project',
    evidence_class: input?.evidence_class ?? null,
    test_status: input?.test_status ?? null,
    reply_to: input?.reply_to ?? null,
    task_id: input?.task_id ?? null,
    correlation_id: input?.correlation_id ?? null,
  };
  const errors = validateMessageEnvelope(message);
  if (errors.length) {
    const error = new Error(`UNIVERSAL_MIND_MESSAGE_INVALID: ${errors.join(',')}`);
    error.code = 'UNIVERSAL_MIND_MESSAGE_INVALID';
    error.details = errors;
    throw error;
  }
  return Object.freeze({
    ...message,
    actor: Object.freeze({ ...message.actor }),
    source_refs: Object.freeze(message.source_refs.map(ref => Object.freeze({ ...ref }))),
  });
}

export function canActorPostMessage(actor, kind) {
  if (!isRecord(actor) || !ACTOR_TYPES.includes(actor.actor_type)) return false;
  if (kind === 'approval_decision') {
    return actor.actor_type === 'human' && actor.actor_id === 'owner';
  }
  return actor.actor_type !== 'system' || kind === 'system_event';
}

export function authorizeProtectedAction(actor, action) {
  if (!PROTECTED_ACTIONS.includes(action)) {
    return { allowed: false, reason: 'ACTION_NOT_IN_AUTHORIZATION_CATALOG' };
  }
  if (actor?.actor_type === 'human' && actor?.actor_id === 'owner') {
    return { allowed: true, reason: 'OWNER_AUTHORIZATION_REQUIRED_AT_EXECUTION_TIME' };
  }
  return { allowed: false, reason: 'HUMAN_OWNER_AUTHORIZATION_REQUIRED' };
}

export function validateTaskContract(task) {
  const errors = [];
  if (!isRecord(task)) return ['TASK_MUST_BE_OBJECT'];
  if (!isText(task.task_id)) errors.push('TASK_ID_REQUIRED');
  if (!isText(task.title)) errors.push('TASK_TITLE_REQUIRED');
  if (!isText(task.objective)) errors.push('TASK_OBJECTIVE_REQUIRED');
  if (!Array.isArray(task.scope) || task.scope.length === 0 || task.scope.some(x => !isText(x))) {
    errors.push('TASK_SCOPE_REQUIRED');
  }
  if (!Array.isArray(task.acceptance_criteria) || task.acceptance_criteria.length === 0 ||
      task.acceptance_criteria.some(x => !isText(x))) {
    errors.push('TASK_ACCEPTANCE_CRITERIA_REQUIRED');
  }
  if (!Array.isArray(task.forbidden_actions) ||
      !PROTECTED_ACTIONS.every(action => task.forbidden_actions.includes(action))) {
    errors.push('TASK_MUST_PRESERVE_ALL_PROTECTED_ACTIONS');
  }
  if (task.operational_eligible !== false) errors.push('TASK_MUST_DEFAULT_TO_NON_OPERATIONAL');
  return errors;
}
