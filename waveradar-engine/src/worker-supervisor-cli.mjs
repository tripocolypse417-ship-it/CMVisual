import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { runParallelCodingWorkers } from './worker-supervisor.mjs';

async function main() {
  const [configPath, outputPath] = process.argv.slice(2);
  if (!configPath || !outputPath) throw new Error('USAGE: npm run agent:workers -- <config.json> <output.json>');
  const config = JSON.parse(await readFile(resolve(configPath), 'utf8'));
  const report = JSON.parse(await readFile(resolve(config.report_path), 'utf8'));
  const promptsMarkdown = await readFile(resolve(config.prompts_path), 'utf8');
  if (!Array.isArray(config.workers)) throw new Error('WORKERS_ARRAY_REQUIRED');
  const workers = config.workers.map(worker => ({
    repositoryPath: resolve(config.repository_path),
    report, promptsMarkdown,
    taskId: worker.task_id,
    baseUrl: worker.base_url,
    model: worker.model,
    runChecks: config.run_checks !== false,
    timeoutMs: config.timeout_ms ?? 120_000
  }));
  const result = await runParallelCodingWorkers({ workers, concurrency: config.concurrency ?? 2 });
  await writeFile(resolve(outputPath), JSON.stringify(result, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  process.stdout.write(JSON.stringify({ status: result.status, concurrency: result.concurrency, results: result.results?.map(item => ({ task_id: item.task_id, status: item.status, worktree_path: item.worktree_path })) }, null, 2) + '\n');
  if (result.status !== 'ALL_PATCHES_READY_FOR_REVIEW') process.exitCode = 2;
}
main().catch(error => { process.stderr.write(String(error?.stack ?? error) + '\n'); process.exitCode = 1; });
