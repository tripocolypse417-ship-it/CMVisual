import assert from 'node:assert/strict';
import {
  buildUniversalWorldMemoryIndex,
  searchUniversalWorldMemory,
  MEMORY_DOMAINS,
} from '../src/lib/universalWorldMemory.js';

const indexedAt = '2026-12-28T12:00:00.000Z';
const worldSnapshot = {
  twin_region_id: 'lebanon-mo-us',
  twin_snapshot_id: 'snapshot-test-001',
  captured_at: indexedAt,
  geographic_reference_json: JSON.stringify({
    region_id: 'lebanon-mo-us',
    snapshot_id: 'snapshot-test-001',
    feature_sets: [{
      layer_key: 'addresses',
      feature_count: 1,
      features: [{
        type: 'Feature',
        id: 42,
        geometry: { type: 'Point', coordinates: [-92.66, 37.68] },
        properties: {
          address: '100 Test Street',
          owner_mailing_address: 'MUST_NOT_BE_INDEXED',
          _twin: {
            sourceId: 'city-addresses',
            sourceName: 'City address points',
            sourceUrl: 'https://example.invalid/addresses',
            evidenceClass: 'PUBLIC_CITY_GIS',
            operationallyVerified: false,
          },
        },
      }],
    }],
  }),
  source_manifest_json: JSON.stringify([{
    source_id: 'city-addresses',
    source_name: 'City address points',
    source_url: 'https://example.invalid/addresses',
    evidence_class: 'PUBLIC_CITY_GIS',
    retrieved_at: indexedAt,
    layer_keys: ['addresses'],
  }]),
};

const temporalProjection = {
  region_id: 'lebanon-mo-us',
  events: [{
    event_id: 'event-001',
    event_type: 'OBSERVATION',
    region_scope: 'LEBANON_DECLARED',
    source_id: 'sensor-01',
    evidence_class: 'MEASURED',
    integrity_state: 'CHECKSUMMED',
    observed_clock_domain: 'UTC_UNIX',
    observed_at: indexedAt,
    timeline_at: indexedAt,
    received_at: indexedAt,
    spatial_status: 'UNAVAILABLE',
    parent_event_ids: [],
  }, {
    event_id: 'event-002',
    event_type: 'OBSERVATION',
    region_scope: 'UNASSIGNED',
    source_id: 'sensor-02',
    evidence_class: 'SIMULATED',
    integrity_state: 'UNASSESSED',
    observed_clock_domain: 'DEVICE_MONOTONIC',
    observed_at: null,
    observed_monotonic_ns: 1234,
    timeline_at: null,
    received_at: indexedAt,
    spatial_status: 'UNAVAILABLE',
  }],
};

const knowledgeRecords = [{
  domain: 'technical',
  record_id: 'contract-001',
  title: 'World model contract',
  summary: 'Canonical schema and integration decision.',
  source_refs: [{ kind: 'DOCUMENT', path: 'docs/world-model-contract.md' }],
  evidence_class: 'DERIVED',
  integrity_state: 'UNASSESSED',
  review_status: 'PROPOSED',
}];

const index = buildUniversalWorldMemoryIndex({
  worldSnapshot, temporalProjection, knowledgeRecords, indexedAt,
});

assert.deepEqual(Object.keys(index.counts), [...MEMORY_DOMAINS]);
assert.equal(index.counts.world, 1);
assert.equal(index.counts.evidence, 3);
assert.equal(index.counts.event, 2);
assert.equal(index.counts.technical, 1);
assert.equal(index.controls.authoritative_source, false);
assert.equal(index.controls.source_records_mutated, false);
assert.equal(index.controls.evidence_promotions_performed, false);
assert.ok(!JSON.stringify(index).includes('MUST_NOT_BE_INDEXED'));
assert.ok(!JSON.stringify(index).includes('owner_mailing_address'));

const worldSearch = searchUniversalWorldMemory(index, { query: '100 Test Street', domains: ['world'] });
assert.equal(worldSearch.result_count, 1);
assert.equal(worldSearch.results[0].record.region_id, 'lebanon-mo-us');
assert.equal(worldSearch.results[0].record.evidence_class, 'PUBLIC_CITY_GIS');
assert.equal(worldSearch.results[0].record.attributes.operationally_verified, false);

const eventSearch = searchUniversalWorldMemory(index, { query: 'sensor-01', domains: ['event'] });
assert.equal(eventSearch.result_count, 1);
assert.equal(eventSearch.results[0].record.event_time, indexedAt);

const monotonicSearch = searchUniversalWorldMemory(index, { query: 'sensor-02', domains: ['event'] });
assert.equal(monotonicSearch.result_count, 1);
assert.equal(monotonicSearch.results[0].record.event_time, null);
assert.equal(monotonicSearch.results[0].record.attributes.observed_monotonic_ns, 1234);

const unassigned = searchUniversalWorldMemory(index, { query: 'sensor-02', domains: ['event'] });
assert.equal(unassigned.result_count, 1);
assert.equal(unassigned.results[0].record.region_id, null, 'unassigned events must remain unassigned');

const filtered = searchUniversalWorldMemory(index, {
  query: 'sensor', domains: ['event'], regionId: 'lebanon-mo-us',
});
assert.equal(filtered.result_count, 1, 'region filtering must exclude unassigned events');

const empty = searchUniversalWorldMemory(index, { query: 'no-such-record' });
assert.equal(empty.result_count, 0);
assert.throws(() => searchUniversalWorldMemory(null), /MEMORY_INDEX_INVALID/);

const repeated = buildUniversalWorldMemoryIndex({
  worldSnapshot, temporalProjection, knowledgeRecords, indexedAt,
});
assert.deepEqual(repeated, index, 'same inputs and index time must produce identical output');

console.log('Universal Memory V1 tests: PASS');
