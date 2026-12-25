// Software qualification only; never grants physical or operational acceptance.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const cwd = fileURLToPath(new URL('../', import.meta.url));
const tests = [
  "scripts/test-omni-network.mjs",
  "scripts/test-omni-pipeline.mjs",
  "scripts/test-omni-research.mjs",
  "scripts/test-omni-stac.mjs",
  "scripts/test-omni-vitals.mjs",
  "scripts/test-omni-world.mjs",
  "scripts/test-physical-validation-evidence.mjs",
  "scripts/test-physical-validation-queue.mjs",
  "scripts/test-benchmark-metrics.mjs",
  "scripts/test-fusion-evaluation.mjs",
  "scripts/test-dataset-admission.mjs",
  "scripts/test-spatial-fusion.mjs",
  "scripts/test-spatial-fusion-evaluation.mjs",
  "scripts/test-incident-replay.mjs",
  "scripts/test-integrated-incident-projection.mjs",
  "scripts/test-authorized-sensor-adapter.mjs",
  "scripts/test-authorized-sensor-incident.mjs",
  "scripts/test-fusion-evidence-bundle.mjs",
  "scripts/test-field-readiness.mjs",
  "scripts/test-capture-diagnostics.mjs",
  "scripts/test-sensor-provenance-projection.mjs",
  "scripts/test-offline-event-journal.mjs",
  "scripts/test-native-sensor-lifecycle.mjs",
  "scripts/test-capability-intelligence.mjs",
  "scripts/test-capability-knowledge-graph.mjs",
  "scripts/test-array-boundaries.mjs",
  "scripts/test-cooperative-notice-projection.mjs"
];
const results = tests.map(test => {
  const run = spawnSync(process.execPath, [test], { cwd, encoding: 'utf8', timeout: 120000, maxBuffer: 4*1024*1024 });
  return { test, status: run.status === 0 && !run.error ? 'PASS' : 'FAIL', exitCode: run.status, signal: run.signal, error: run.error?.message ?? null, stdout: run.stdout ?? '', stderr: run.stderr ?? '' };
});
const passed = results.every(r => r.status === 'PASS');
console.log(JSON.stringify({schemaVersion:1, evidenceClass:'software-test', softwareStatus:passed?'PASS':'FAIL', datasetBenchmark:'NOT_RUN', physicalValidation:'NOT_ESTABLISHED', operationalAcceptance:'NOT_ESTABLISHED', nodeVersion:process.version, results},null,2));
process.exitCode = passed ? 0 : 1;
