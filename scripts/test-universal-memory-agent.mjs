import assert from 'node:assert/strict';
import { buildUniversalWorldMemoryIndex } from '../src/lib/universalWorldMemory.js';
import { buildAgentMemoryContext } from '../src/lib/universalMemoryAgentAdapter.js';

const indexedAt = '2026-12-28T12:00:00.000Z';
const index = buildUniversalWorldMemoryIndex({
  worldSnapshot: {
    twin_region_id: 'lebanon-mo-us',
    twin_snapshot_id: 'snapshot-agent-test',
    captured_at: indexedAt,
    geographic_reference_json: JSON.stringify({
      region_id: 'lebanon-mo-us',
      snapshot_id: 'snapshot-agent-test',
      feature_sets: [{
        layer_key: 'roads',
        features: [{
          id: 7,
          geometry: { type: 'LineString', coordinates: [[-92.66, 37.68], [-92.65, 37.68]] },
          properties: {
            fename: 'Elm Street',
            _twin: {
              sourceId: 'city-roads',
              sourceName: 'City road centerlines',
              evidenceClass: 'PUBLIC_CITY_GIS',
            },
          },
        }],
      }],
    }),
    source_manifest_json: '[]',
  },
  indexedAt,
});

const context = buildAgentMemoryContext({
  index,
  task: { task_id: 'gis-review-01', title: 'Review Elm Street geometry and source provenance' },
  regionId: 'lebanon-mo-us',
});
assert.equal(context.status, 'CONTEXT_FOUND');
assert.equal(context.task_id, 'gis-review-01');
assert.equal(context.context[0].title, 'Elm Street');
assert.equal(context.context[0].source_refs[0].kind, 'WORLD_SNAPSHOT_FEATURE');
assert.equal(context.controls.read_only, true);
assert.equal(context.controls.memory_write_allowed, false);
assert.equal(context.controls.evidence_promotion_allowed, false);
assert.equal(context.controls.operational_action_authority, false);

const blocked = buildAgentMemoryContext({ index, task: { title: 'No task ID' } });
assert.equal(blocked.status, 'BLOCKED');
assert.equal(blocked.reason, 'TASK_ID_REQUIRED');

const empty = buildAgentMemoryContext({
  index, task: { task_id: 'task-2' }, query: 'unrelated unknown term',
});
assert.equal(empty.status, 'NO_MATCHING_CONTEXT');
assert.equal(empty.context.length, 0);

console.log('Universal Memory agent-context adapter tests: PASS');
