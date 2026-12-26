import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { evaluateMirrorBatch } from '../src/lib/verifiedTestMirror.js';

const inputPath = process.argv[2];
const outputPath = process.argv[3];
if (!inputPath) {
  console.error('Usage: node scripts/run-verified-test-mirror.mjs <events.jsonl> [report.json]');
  process.exit(2);
}
const source = await readFile(resolve(inputPath), 'utf8');
const events = source.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map((line, index) => {
  try { return JSON.parse(line); }
  catch { throw new Error(`Invalid JSON on input line ${index + 1}`); }
});
const report = evaluateMirrorBatch(events);
const serialized = JSON.stringify(report, null, 2) + '\n';
if (outputPath) {
  const target = resolve(outputPath);
  await mkdir(resolve(target, '..'), { recursive: true });
  await writeFile(target, serialized, 'utf8');
}
process.stdout.write(serialized);
if (report.status === 'FAIL') process.exitCode = 1;
