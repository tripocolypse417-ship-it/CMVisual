import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildAgentDispatchPacket } from '../src/dispatch.mjs';

const commit = 'a'.repeat(40);
const prompts = `# WaveRadar Agent Prompts

## Shared instructions for every role
Never invent evidence. Do not merge or deploy.

## Implementation Builder
Implement only the assigned task and return signed test artifacts.
`;
const task = status => ({
  task_id: 'evidence_ingestion.event_contract',
  status,
  assigned_role: 'Implementation Builder',
  scope: { base_commit: commit, allowed_paths: ['schemas/**','scripts/**'] },
  acceptance_criteria: ['positive fixtures pass','unknown fields fail'],
  forbidden_actions: ['MERGE','DEPLOY','SUBMIT','PURCHASE','DELETE_SOURCE_EVIDENCE','PROMOTE_EVIDENCE','CONTROL_PHYSICAL_EQUIPMENT']
});
const report = status => ({ engine_version: '1.1.0', operational_eligible: false, development_queue: [task(status)] });

describe('WaveRadar deterministic agent dispatch packet', () => {
  it('builds a stable packet only for eligible, scoped tasks', () => {
    const first = buildAgentDispatchPacket({ report: report('READY_FOR_AGENT'), taskId: task('READY_FOR_AGENT').task_id, promptsMarkdown: prompts });
    const second = buildAgentDispatchPacket({ report: report('READY_FOR_AGENT'), taskId: task('READY_FOR_AGENT').task_id, promptsMarkdown: prompts });
    assert.equal(first.status, 'READY_TO_DISPATCH');
    assert.equal(first.packet_sha256, second.packet_sha256);
    assert.equal(first.packet.non_negotiable_controls.merge_authorized, false);
    assert.ok(first.packet.shared_instructions.includes('Never invent evidence'));
    assert.ok(first.packet.role_instructions.includes('Implement only the assigned task'));
  });
  it('refuses dependency-blocked tasks', () => {
    const result = buildAgentDispatchPacket({ report: report('BLOCKED_BY_DEPENDENCY'), taskId: task('BLOCKED_BY_DEPENDENCY').task_id, promptsMarkdown: prompts });
    assert.equal(result.status, 'BLOCKED');
    assert.equal(result.reason, 'TASK_NOT_READY:BLOCKED_BY_DEPENDENCY');
  });
  it('refuses missing role prompts and incomplete task scope', () => {
    const missingPrompt = buildAgentDispatchPacket({ report: report('READY_FOR_AGENT'), taskId: task('READY_FOR_AGENT').task_id, promptsMarkdown: '## Shared instructions for every role\nRules.' });
    assert.equal(missingPrompt.reason, 'ROLE_PROMPT_MISSING');
    const incomplete = report('READY_FOR_AGENT');
    incomplete.development_queue[0].scope.allowed_paths = [];
    const noScope = buildAgentDispatchPacket({ report: incomplete, taskId: task('READY_FOR_AGENT').task_id, promptsMarkdown: prompts });
    assert.equal(noScope.reason, 'TASK_SCOPE_OR_BASE_COMMIT_INVALID');
    const unsafe = report('READY_FOR_AGENT');
    unsafe.development_queue[0].forbidden_actions = ['MERGE','DEPLOY'];
    const missingProhibitions = buildAgentDispatchPacket({ report: unsafe, taskId: task('READY_FOR_AGENT').task_id, promptsMarkdown: prompts });
    assert.equal(missingProhibitions.reason, 'MANDATORY_SAFETY_PROHIBITIONS_MISSING');
  });
});
