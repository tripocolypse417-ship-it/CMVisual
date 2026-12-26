import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { digestObject, evaluateProject } from './engine.mjs';
import { verifyLedger } from './ledger.mjs';

const [inputPath, outputPath] = process.argv.slice(2);
if (!inputPath) {
  process.stderr.write('Usage: node waveradar-engine/src/cli.mjs <project-input.json> [report.json]\n');
  process.exit(2);
}
const input = JSON.parse(await readFile(resolve(inputPath), 'utf8'));
const readJson = async (inline, path) => inline ?? (path ? JSON.parse(await readFile(resolve(path), 'utf8')) : []);
const registry = await readJson(input.registry, input.registry_path);
let evidence = await readJson(input.evidence, input.evidence_path);
let testRuns = await readJson(input.test_runs, input.test_runs_path);
let ledgerVerification = null;
if (input.ledger_path) {
  ledgerVerification = await verifyLedger(resolve(input.ledger_path));
  if (ledgerVerification.status !== 'PASS') {
    process.stderr.write('Evidence ledger verification failed: ' + ledgerVerification.reason + '\n');
    process.exit(1);
  }
  evidence = [...evidence, ...ledgerVerification.records.filter(r => r.record_type === 'EVIDENCE_REGISTERED').map(r => r.payload)];
  testRuns = [...testRuns, ...ledgerVerification.records.filter(r => r.record_type === 'TEST_RUN_RECORDED').map(r => r.payload)];
}
const report = await evaluateProject({ registry, evidence, testRuns, artifactRoot: resolve(input.artifact_root ?? '.'), trustStore: input.trust_store ?? {}, targetCommit: input.target_commit ?? null });
if (ledgerVerification) {
  report.ledger = { status: ledgerVerification.status, records: ledgerVerification.records.length, head_hash: ledgerVerification.head_hash };
  report.report_digest = digestObject({ ...report, generated_at: undefined, report_digest: undefined });
}
const output = JSON.stringify(report, null, 2) + '\n';
if (outputPath) {
  const target = resolve(outputPath);
  await mkdir(resolve(target, '..'), { recursive: true });
  await writeFile(target, output, 'utf8');
}
process.stdout.write(output);
if (report.status === 'FAIL') process.exitCode = 1;
