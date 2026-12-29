import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../base44/functions/universalMindProviderStatus/entry.ts', import.meta.url), 'utf8');
const registry = await readFile(new URL('../src/lib/universalMindProviderRegistry.js', import.meta.url), 'utf8');
const ids = [...registry.matchAll(/id: '([a-z]+)'/g)].map(match => match[1]);
const configured = [...source.matchAll(/id: '([a-z]+)', name:/g)].map(match => match[1]);
assert.equal(ids.length, 13);
assert.deepEqual(configured, ids);
assert.ok(source.includes('base44.auth.me()'));
assert.ok(source.includes('Deno.env.get(provider.secret)'));
assert.ok(source.includes('dispatchEnabled: false'));
assert.ok(source.includes('liveHealth: \'NOT_TESTED\''));
assert.equal(source.includes('asServiceRole'), false);
assert.equal(source.includes('console.log'), false);
assert.equal(source.includes('secretValue'), false);
console.log('Universal Mind provider inventory security tests: PASS');
