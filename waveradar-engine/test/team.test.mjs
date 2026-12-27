import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildAgentTeamPlan } from '../src/team.mjs';

const commit = 'a'.repeat(40);
const forbidden = ['MERGE','DEPLOY','SUBMIT','PURCHASE','DELETE_SOURCE_EVIDENCE','PROMOTE_EVIDENCE','CONTROL_PHYSICAL_EQUIPMENT'];
const task = (id, role, status = 'READY_FOR_AGENT') => ({
  task_id: id, capability_id: id.split('.')[0], gate_id: id.split('.')[1],
  assigned_role: role, status,
  scope: { base_commit: commit, allowed_paths: ['waveradar-engine/**'] },
  acceptance_criteria: ['tests pass', 'scope preserved'],
  forbidden_actions: forbidden
});
const prompts = `## Shared instructions for every role
Never invent evidence. Never merge or deploy.

## Contract Engineer
Own schemas and reject malformed input.

## Evidence Engineer
Preserve source bytes and provenance.
`;
const report = () => ({
  operational_eligible: false,
  report_digest: 'f'.repeat(64),
  development_queue: [
    task('evidence_ingestion.contract', 'Contract Engineer'),
    task('evidence_ingestion.raw_evidence', 'Evidence Engineer'),
    task('device_identity.enrollment', 'Device Systems Engineer', 'BLOCKED_BY_DEPENDENCY')
  ]
});

describe('WaveRadar multi-specialist team plan', () => {
  it('creates deterministic packets grouped by specialist role without starting execution', () => {
    const first = buildAgentTeamPlan({ report: report(), promptsMarkdown: prompts });
    const second = buildAgentTeamPlan({ report: report(), promptsMarkdown: prompts });
    assert.equal(first.status, 'READY_TO_DISPATCH');
    assert.equal(first.plan_sha256, second.plan_sha256);
    assert.equal(first.summary.eligible_tasks, 2);
    assert.equal(first.summary.blocked_tasks, 1);
    assert.equal(first.summary.specialist_roles, 2);
    assert.deepEqual(first.by_role['Contract Engineer'], ['evidence_ingestion.contract']);
    assert.equal(first.controls.execution_started, false);
    assert.equal(first.controls.external_provider_required, false);
    assert.equal(first.controls.merge_authorized, false);
  });

  it('fails closed when a ready task has no specialist prompt', () => {
    const result = buildAgentTeamPlan({
      report: report(),
      promptsMarkdown: '## Shared instructions for every role\nRules.'
    });
    assert.equal(result.status, 'BLOCKED');
    assert.equal(result.reason, 'ONE_OR_MORE_READY_TASKS_FAILED_DISPATCH_PREFLIGHT');
    assert.equal(result.execution_started, false);
  });

  it('reports blocked prerequisites instead of dispatching them', () => {
    const input = report();
    input.development_queue = [task('device_identity.enrollment', 'Device Systems Engineer', 'BLOCKED_BY_DEPENDENCY')];
    const result = buildAgentTeamPlan({ report: input, promptsMarkdown: prompts });
    assert.equal(result.status, 'NO_READY_TASKS');
    assert.equal(result.packets.length, 0);
    assert.equal(result.blocked[0].status, 'BLOCKED_BY_DEPENDENCY');
  });
});
