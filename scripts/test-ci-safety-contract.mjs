import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [pkgText, lockText, quality, android, offline, readme] = await Promise.all([
  read('package.json'),
  read('package-lock.json'),
  read('.github/workflows/quality-checks.yml'),
  read('.github/workflows/build-android.yml'),
  read('.github/workflows/offline-cloud-checks.yml'),
  read('README.md'),
]);
const pkg = JSON.parse(pkgText);
const lock = JSON.parse(lockText);

assert.equal(pkg.name, 'waveradar-cmvisual');
assert.equal(lock.name, pkg.name);
assert.equal(lock.packages?.['']?.name, pkg.name);
assert.ok(pkg.scripts['test:all'].includes('test:ci-safety-contract'));
assert.ok(pkg.scripts['test:all'].includes('test-offline-event-journal'));
assert.ok(pkg.scripts['test:all'].includes('audit:runtime'));
assert.equal(pkg.scripts['audit:runtime'], 'node scripts/audit-operational-runtime.mjs');

for (const [name, workflow] of [['quality', quality], ['android', android], ['offline', offline]]) {
  assert.match(workflow, /permissions:\\s*\\n\\s+contents:\\s*read/, `${name} workflow must be read-only`);
  assert.match(workflow, /npm ci/, `${name} workflow must install from the lockfile`);
  assert.match(workflow, /npm run test:all/, `${name} workflow must run the complete suite`);
}

assert.doesNotMatch(android, /contents:\\s*write/, 'Android CI must not have repository write permission');
assert.doesNotMatch(android, /gh release create/, 'debug APK CI must not publish releases');
assert.equal((offline.match(/^concurrency:/gm) || []).length, 1, 'offline workflow must have exactly one concurrency policy');
assert.match(readme, /Historical baseline snapshot.*not live status/i);

console.log('WaveRadar CI safety contract tests: PASS');
