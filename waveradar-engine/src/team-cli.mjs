import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { buildAgentTeamPlan } from './team.mjs';

const [reportPath, promptsPath, outputPath] = process.argv.slice(2);
if (!reportPath || !promptsPath) {
  process.stderr.write('Usage: node waveradar-engine/src/team-cli.mjs <project-report.json> <agents/prompts.md> [team-plan.json]\\n');
  process.exit(2);
}
const report = JSON.parse(await readFile(resolve(reportPath), 'utf8'));
const promptsMarkdown = await readFile(resolve(promptsPath), 'utf8');
const result = buildAgentTeamPlan({ report, promptsMarkdown });
const output = JSON.stringify(result, null, 2) + '\\n';
if (outputPath) {
  const target = resolve(outputPath);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, output, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
} else process.stdout.write(output);
if (result.status === 'BLOCKED') process.exitCode = 3;
