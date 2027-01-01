import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const board = await read('../base44/functions/universalMindBoard/entry.ts');
const tasks = await read('../base44/functions/universalMindTasks/entry.ts');
const boardSchema = await read('../base44/entities/UniversalMindBoardMessage.jsonc');
const taskSchema = await read('../base44/entities/UniversalMindTask.jsonc');
const ui = await read('../src/pages/UniversalMind.jsx');

for (const source of [board, tasks]) {
  assert.ok(source.includes('base44.auth.me()'));
  assert.ok(source.includes('UNIVERSAL_MIND_OWNER_USER_ID'));
  assert.ok(source.includes('OWNER_AUTHORIZATION_REQUIRED'));
  assert.ok(source.includes('created_by_id: user.id') || source.includes('{ created_by_id: user.id'));
  assert.ok(source.includes('cache-control'));
  assert.equal(source.includes('asServiceRole'), false);
}
assert.ok(board.includes('UniversalMindBoardMessage.filter'));
assert.ok(board.includes('UniversalMindBoardMessage.create'));
assert.ok(board.includes('OWNER_PRIVATE_CROSS_DEVICE'));
assert.ok(board.includes('message.protocol !== PROTOCOL'));
assert.ok(board.includes('OWNER_CHANNELS.has(message.channel)'));
assert.ok(board.includes('message.body.length > 20000'));
assert.equal(board.includes("action === 'delete'"), false);
assert.ok(tasks.includes('UniversalMindTask.filter'));
assert.ok(tasks.includes('UniversalMindTask.create'));
assert.ok(tasks.includes('existing.created_by_id !== user.id'));
assert.ok(tasks.includes("STATUSES.has(body.status)"));
assert.ok(tasks.includes("AGENTS.has(body.assigned_agent)"));
assert.equal(tasks.includes("action === 'delete'"), false);
for (const schema of [boardSchema, taskSchema]) {
  assert.ok(schema.includes('"read": { "created_by_id": "{{user.id}}" }'));
  assert.ok(schema.includes('"create": { "created_by_id": "{{user.id}}" }'));
  assert.equal(schema.includes('"delete":'), false);
}
assert.ok(ui.includes("base44.functions.invoke('universalMindBoard'"));
assert.ok(ui.includes("base44.functions.invoke('universalMindTasks'"));
assert.ok(ui.includes('window.setInterval'));
assert.ok(ui.includes('OWNER-SCOPED SERVER JOURNAL'));
assert.ok(ui.includes('ADD TO SHARED QUEUE'));
assert.equal(ui.includes('localStorage'), false);
assert.equal(ui.includes('STORAGE_KEY'), false);
console.log('Universal Mind shared collaboration services and UI contract: PASS');
