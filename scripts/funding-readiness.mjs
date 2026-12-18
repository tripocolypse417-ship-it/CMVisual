import { readFileSync } from 'node:fs';
const input = JSON.parse(readFileSync(new URL('../data/funding-milestones.json', import.meta.url), 'utf8'));
const statuses = new Set(['not_submitted','outreach_sent','intake_submitted','meeting_scheduled','application_submitted','award_verified']);
if (input.schemaVersion !== 1 || !Array.isArray(input.milestones) || !/^\\d{4}-\\d{2}-\\d{2}$/.test(input.verifiedAt)) throw Error('Invalid funding record');
const ids = new Set();
for (const m of input.milestones) {
  if (!m.id || ids.has(m.id) || !statuses.has(m.status) || !m.evidence || !m.next) throw Error('Invalid or duplicate milestone');
  if (m.status === 'award_verified') throw Error('Award status requires separate verified-award review');
  ids.add(m.id);
}
const daysOld = Math.floor((Date.now() - Date.parse(input.verifiedAt + 'T00:00:00Z')) / 86400000);
const result = { schemaVersion:1, generatedAt:new Date().toISOString(), sourceVerifiedAt:input.verifiedAt, stale:daysOld > 7, awardVerified:false, fundsReceivedVerified:false, milestones:input.milestones };
process.stdout.write(JSON.stringify(result,null,2)+'\\n');
if (result.stale) process.stderr.write('WARNING: funding milestones need human verification; no automatic claims of current status.\\n');
