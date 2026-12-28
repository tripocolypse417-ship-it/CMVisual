/**
 * Task-scoped, read-only retrieval adapter for WaveRadar-owned specialist agents.
 * It supplies source-cited memory context; it does not execute agents or write memory.
 */
import { MEMORY_DOMAINS, searchUniversalWorldMemory } from './universalWorldMemory.js';

const text = value => typeof value === 'string' && value.trim().length > 0;

export function buildAgentMemoryContext({
  index,
  task,
  query = '',
  domains = MEMORY_DOMAINS,
  regionId = null,
  limit = 10,
} = {}) {
  const taskId = task?.task_id;
  const resolvedQuery = text(query)
    ? query.trim()
    : [task?.title, task?.objective, task?.description].filter(text).join(' ').trim();

  if (!text(taskId)) {
    return { status: 'BLOCKED', reason: 'TASK_ID_REQUIRED', context: [], controls: { read_only: true } };
  }
  if (!text(resolvedQuery)) {
    return { status: 'BLOCKED', reason: 'TASK_QUERY_REQUIRED', task_id: taskId, context: [], controls: { read_only: true } };
  }

  const result = searchUniversalWorldMemory(index, {
    query: resolvedQuery,
    domains,
    regionId,
    limit,
  });

  const context = result.results.map(({ record, score, matched_terms }) => ({
    memory_id: record.memory_id,
    domain: record.domain,
    title: record.title,
    summary: record.summary,
    region_id: record.region_id,
    event_time: record.event_time,
    knowledge_time: record.knowledge_time,
    evidence_class: record.evidence_class,
    integrity_state: record.integrity_state,
    source_refs: record.source_refs,
    review_status: record.attributes?.review_status ?? null,
    retrieval_score: score,
    matched_terms,
  }));

  return {
    protocol: 'waveradar-agent-memory-context-v1',
    status: context.length ? 'CONTEXT_FOUND' : 'NO_MATCHING_CONTEXT',
    task_id: taskId,
    memory_index_id: index.index_id,
    query: resolvedQuery,
    result_count: context.length,
    context,
    controls: {
      read_only: true,
      memory_write_allowed: false,
      evidence_promotion_allowed: false,
      operational_action_authority: false,
      source_refs_required_for_claims: true,
    },
    limitations: [
      'This adapter supplies retrieval context only; it does not authenticate agent identity or authorize data access.',
      'Retrieved records are not automatically trusted facts; evidence class, integrity state and review status must be preserved.',
      'Agents cannot write canonical memory or promote evidence through this adapter.',
    ],
  };
}
