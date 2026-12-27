import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { runLocalAgent } from './agent-runner.mjs';

const [reportPath, taskId, promptsPath, baseUrl, model, outputPath] = process.argv.slice(2);
if (!reportPath || !taskId || !promptsPath || !baseUrl || !model) {
  process.stderr.write('Usage: node waveradar-engine/src/agent-cli.mjs <project-report.json> <task-id> <agents/prompts.md> <loopback-base-url> <local-model-name> [proposal.json]\n');
  process.exit(2);
}
const report = JSON.parse(await readFile(resolve(reportPath), 'utf8'));
const promptsMarkdown = await readFile(resolve(promptsPath), 'utf8');
const result = await runLocalAgent({ report, taskId, promptsMarkdown, baseUrl, model });
const output = JSON.stringify(result, null, 2) + '\n';
if (outputPath) {
  const target = resolve(outputPath);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, output, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
} else process.stdout.write(output);
if (result.status !== 'PROPOSAL_ONLY') process.exitCode = 3;
