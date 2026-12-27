import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';

const root = new URL('../', import.meta.url);
const readJson = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const readText = async path => readFile(new URL(path, root), 'utf8');

describe('WaveRadar owned agent role registry', () => {
  it('has unique stable role IDs and names', async () => {
    const registry = await readJson('agents/roles.json');
    const ids = registry.roles.map(role => role.id);
    const names = registry.roles.map(role => role.name);
    assert.equal(new Set(ids).size, ids.length, 'role IDs must be unique');
    assert.equal(new Set(names).size, names.length, 'role names must be unique');
    for (const role of registry.roles) {
      assert.match(role.id, /^[a-z][a-z0-9_]*$/);
      assert.ok(role.mission);
      assert.ok(role.may.length > 0);
      assert.ok(role.must_not.length > 0);
    }
  });

  it('registers every role used by capability gates and role prompts', async () => {
    const registry = await readJson('agents/roles.json');
    const capabilities = await readJson('config/capabilities.json');
    const prompts = await readText('agents/prompts.md');
    const registered = new Set(registry.roles.map(role => role.name));
    const gateRoles = capabilities.capabilities.flatMap(capability =>
      capability.gates.map(gate => gate.agent_role));
    const promptRoles = prompts.split(/\\r?\\n/)
      .filter(line => line.startsWith('## ') && line !== '## Shared instructions for every role')
      .map(line => line.slice(3).trim());

    for (const role of [...gateRoles, ...promptRoles]) {
      assert.ok(registered.has(role), 'unregistered agent role: ' + role);
    }
  });

  it('preserves non-negotiable evidence and operational boundaries', async () => {
    const registry = await readJson('agents/roles.json');
    const invariants = new Set(registry.global_invariants);
    for (const invariant of [
      'all claims point to immutable evidence references',
      'test output is bound to exact commit',
      'independent review requires a different trusted identity from implementer',
      'no agent can promote evidence class',
      'no agent can merge or deploy',
      'no agent can write to production evidence stores',
      'missing proof means BLOCKED or NOT TESTED'
    ]) assert.ok(invariants.has(invariant), 'missing invariant: ' + invariant);
  });
});
