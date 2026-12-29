import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateMemoryInput, normalizeMemoryStatus } from '../base44/shared/universalMindMemoryPolicy.js';

const valid = {
  title: 'Decision: use local-first memory',
  content: 'Keep persistent owner workspace memory independent from provider-specific memory.',
  memory_type: 'DECISION',
  classification: 'INTERNAL',
  tags: ['architecture', 'local-first'],
  provenance: { source: 'owner-approved design', evidence_class: 'DERIVED' },
};
assert.equal(validateMemoryInput(valid).ok, true);
assert.equal(validateMemoryInput({ ...valid, title: '' }).ok, false);
assert.equal(validateMemoryInput({ ...valid, content: 'x'.repeat(12001) }).ok, false);
assert.equal(validateMemoryInput({ ...valid, memory_type: 'UNKNOWN' }).ok, false);
assert.equal(validateMemoryInput({ ...valid, classification: 'TOP_SECRET' }).ok, false);
assert.equal(validateMemoryInput({ ...valid, tags: Array(13).fill('tag') }).ok, false);
assert.equal(validateMemoryInput({ ...valid, tags: ['x'.repeat(41)] }).ok, false);
assert.equal(validateMemoryInput({ ...valid, provenance: { x: 'x'.repeat(4100) } }).ok, false);
assert.equal(validateMemoryInput({ content: 'replacement text' }, { partial: true }).ok, true);
assert.equal(validateMemoryInput({}, { partial: true }).ok, true);
assert.equal(normalizeMemoryStatus('ARCHIVED'), 'ARCHIVED');
assert.equal(normalizeMemoryStatus('unexpected'), 'ACTIVE');
const schema = await readFile(new URL('../base44/entities/UniversalMindMemory.jsonc', import.meta.url), 'utf8');
const handler = await readFile(new URL('../base44/functions/universalMindMemory/entry.ts', import.meta.url), 'utf8');
assert.match(schema, /"read": \\{ "created_by_id": "\\{\\{user\\.id\\}\\}" \\}/);
assert.match(schema, /"create": \\{ "created_by_id": "\\{\\{user\\.id\\}\\}" \\}/);
assert.match(schema, /"update": \\{ "created_by_id": "\\{\\{user\\.id\\}\\}" \\}/);
assert.match(schema, /"delete": \\{ "created_by_id": "\\{\\{user\\.id\\}\\}" \\}/);
assert.match(handler, /base44\\.auth\\.me\\(\\)/);
assert.match(handler, /base44\\.entities\\.UniversalMindMemory\\.filter/);
assert.doesNotMatch(handler, /asServiceRole/);
assert.doesNotMatch(handler, /fetch\\s*\\(/);
console.log('Universal Mind persistent-memory policy and source security tests: PASS');
