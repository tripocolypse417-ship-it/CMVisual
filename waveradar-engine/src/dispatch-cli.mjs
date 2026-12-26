import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { buildAgentDispatchPacket } from './dispatch.mjs';

const [reportPath, taskId, promptsPath, outputPath] = process.argv.slice(2);
if (!reportPath || !taskId || !promptsPath) {
  process.stderr.write('Usage: node waveradar-engine/src/dispatch-cli.mjs <project-report.json> <task-id> <agents/prompts.md> [packet.json]\n');
  process.exit(2);
}
const report = JSON.parse(await readFile(resolve(reportPath), 'utf8'));
const promptsMarkdown = await readFile(resolve(promptsPath), 'utf8');
const result = buildAgentDispatchPacket({ report, taskId, promptsMarkdown });
if (result.status !== 'READY_TO_DISPATCH') {
  process.stderr.write(JSON.stringify(result, null, 2) + '\n');
  process.exit(3);
}
const output = JSON.stringify(result, null, 2) + '\n';
if (outputPath) {
  const target = resolve(outputPath);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, output, 'utf8');
} else process.stdout.write(output);
