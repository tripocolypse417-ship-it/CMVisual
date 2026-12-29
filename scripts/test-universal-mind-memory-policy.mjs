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
assert.ok(schema.includes('"read": { "created_by_id": "{{user.id}}" }'));
assert.ok(schema.includes('"create": { "created_by_id": "{{user.id}}" }'));
assert.ok(schema.includes('"update": { "created_by_id": "{{user.id}}" }'));
assert.ok(schema.includes('"delete": { "created_by_id": "{{user.id}}" }'));
assert.ok(handler.includes('base44.auth.me()'));
assert.ok(handler.includes('UNIVERSAL_MIND_OWNER_USER_ID'));
assert.ok(handler.includes('created_by_id: user.id'));
assert.ok(handler.includes('existing.created_by_id !== user.id'));
assert.ok(handler.includes('base44.entities.UniversalMindMemory.filter'));
assert.ok(handler.includes('rawBody.length > 20000'));
assert.ok(handler.includes("status: 413"));
assert.ok(handler.includes("INVALID_JSON"));
assert.equal(handler.includes('asServiceRole'), false);
assert.equal(handler.includes('fetch('), false);
console.log('Universal Mind persistent-memory policy and source security tests: PASS');
