import fs from 'node:fs';

const input = process.argv[2] || 'npm-audit.json';
const output = process.argv[3] || 'npm-audit-summary.json';
if (!fs.existsSync(input)) {
  throw new Error('npm audit report was not produced');
}
const report = JSON.parse(fs.readFileSync(input, 'utf8'));
if (!report.metadata?.vulnerabilities) {
  const unavailable = { status: 'UNAVAILABLE', error: report.error?.summary || 'Audit metadata missing' };
  fs.writeFileSync(output, JSON.stringify(unavailable, null, 2) + '\n');
  console.log(JSON.stringify(unavailable, null, 2));
  process.exit(0);
}
const packages = Object.entries(report.vulnerabilities || {}).map(([name, item]) => ({
  name,
  severity: item.severity,
  direct: Boolean(item.isDirect),
  affectedRange: item.range || null,
  fixAvailable: item.fixAvailable ?? false,
  advisories: (item.via || []).filter(v => typeof v === 'object').map(v => ({
    title: v.title,
    severity: v.severity,
    url: v.url,
    range: v.range,
  })),
})).sort((a, b) => {
  const rank = { critical: 0, high: 1, moderate: 2, low: 3, info: 4 };
  return (rank[a.severity] ?? 5) - (rank[b.severity] ?? 5) || a.name.localeCompare(b.name);
});
const summary = {
  status: 'AUDIT_COMPLETED',
  generatedAt: new Date().toISOString(),
  counts: report.metadata.vulnerabilities,
  packageCount: packages.length,
  packages,
};
fs.writeFileSync(output, JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
const stepSummary = process.env.GITHUB_STEP_SUMMARY;
if (stepSummary) {
  const counts = summary.counts;
  fs.appendFileSync(stepSummary, [
    `## Dependency vulnerability inventory: ${input}`,
    '',
    `- Critical: ${counts.critical || 0}`,
    `- High: ${counts.high || 0}`,
    `- Moderate: ${counts.moderate || 0}`,
    `- Low: ${counts.low || 0}`,
    `- Affected packages: ${packages.length}`,
    '',
    'This inventory is informational; upgrades require compatibility and regression testing.',
    '',
  ].join('\n'));
}
