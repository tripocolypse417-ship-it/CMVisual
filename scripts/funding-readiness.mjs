import { readFileSync } from 'node:fs';
const milestones = [
  { id: 'cdc-sbir', status: 'outreach_sent', next: 'await_research_fit_response' },
  { id: 'innovate-somo', status: 'outreach_sent', next: 'complete_intake_and_schedule_discovery' },
  { id: 'vipc', status: 'outreach_sent', next: 'schedule_january_meeting' },
  { id: 'nsf-project-pitch', status: 'not_submitted', next: 'complete_suitability_assessment' },
];
const valid = new Set(['outreach_sent','not_submitted','intake_submitted','meeting_scheduled','application_submitted','award_verified']);
for (const item of milestones) {
  if (!valid.has(item.status)) throw new Error('Unknown status');
  if (item.status === 'award_verified') throw new Error('Award requires independent external verification');
}
const result = { schemaVersion: 1, generatedAt: new Date().toISOString(), awardVerified: false, fundsReceivedVerified: false, milestones };
process.stdout.write(JSON.stringify(result, null, 2) + '\n');
