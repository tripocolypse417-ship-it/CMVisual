import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { describe, it } from 'node:test';
import { runLocalAgent } from '../src/agent-runner.mjs';

const commit = 'a'.repeat(40);
const forbidden = ['MERGE','DEPLOY','SUBMIT','PURCHASE','DELETE_SOURCE_EVIDENCE','PROMOTE_EVIDENCE','CONTROL_PHYSICAL_EQUIPMENT'];
const task = {
  task_id: 'evidence_ingestion.event_contract', status: 'READY_FOR_AGENT',
  assigned_role: 'Contract Engineer',
  scope: { base_commit: commit, allowed_paths: ['schemas/**'] },
  acceptance_criteria: ['unknown fields fail closed'],
  forbidden_actions: forbidden
};
const report = { operational_eligible: false, development_queue: [task] };
const prompts = '## Shared instructions for every role\nNever invent evidence.\n\n## Contract Engineer\nOwn the schemas.';
describe('WaveRadar local specialist agent runner', () => {
  it('returns an explicitly untrusted proposal without claiming code execution', async t => {
    const server = createServer(async (req, res) => {
      for await (const chunk of req) { void chunk; }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: 'Inspect schema tests, then add negative fixtures.' } }] }));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
    const result = await runLocalAgent({
      report, taskId: task.task_id, promptsMarkdown: prompts,
      baseUrl: 'http://127.0.0.1:' + server.address().port, model: 'local-test'
    });
    assert.equal(result.status, 'PROPOSAL_ONLY');
    assert.equal(result.execution_started, true);
    assert.equal(result.files_changed, false);
    assert.equal(result.tests_executed, false);
    assert.equal(result.accepted_for_review, false);
    assert.equal(result.merge_authorized, false);
    assert.equal(result.proposal, 'Inspect schema tests, then add negative fixtures.');
  });

  it('does not contact a model for dependency-blocked tasks', async () => {
    const blocked = { ...task, status: 'BLOCKED_BY_DEPENDENCY' };
    const result = await runLocalAgent({
      report: { operational_eligible: false, development_queue: [blocked] },
      taskId: task.task_id, promptsMarkdown: prompts,
      baseUrl: 'https://example.com', model: 'must-not-be-called'
    });
    assert.equal(result.status, 'BLOCKED');
    assert.equal(result.execution_started, false);
  });
});
