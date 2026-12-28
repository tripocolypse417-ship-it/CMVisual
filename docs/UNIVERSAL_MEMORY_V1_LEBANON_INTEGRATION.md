# WaveRadar Universal Memory V1 — Lebanon Twin Integration

**Status:** implementation branch; deterministic, read-only index.  
**Region:** `lebanon-mo-us`.  
**Version:** `waveradar-universal-memory-v1`.

## Purpose

Provide one retrieval layer across the Lebanon world snapshot, canonical event projection, and explicitly referenced technical/research/decision/learning records. The memory index is rebuildable. It does not become a second evidence ledger or replace source systems.

## Integrated inputs

- **World:** `buildLebanonWorldModelSnapshot()` output, including `geographic_reference_json` and `source_manifest_json`.
- **Events:** output from `buildLebanonTemporalEvidenceProjection()`.
- **Other knowledge:** explicitly supplied records with a domain, stable record ID, title and one or more source references.

## Seven domains

1. `world` — buildings, addresses, roads, infrastructure and other spatial entities.
2. `evidence` — source manifests and event evidence metadata.
3. `event` — observations and other canonical event-envelope projections.
4. `technical` — architecture, code, contracts and test results.
5. `research` — publications, hypotheses, experiments and findings.
6. `decision` — decisions, alternatives, approvals and outcomes.
7. `learning` — corrections, failure analysis and reviewed lessons.

The V1 builder creates the first three domains from the twin/event inputs. The remaining domains accept only explicit source-referenced records; they are not populated with invented or inferred knowledge.

## Data and trust rules

- The original world snapshot and event envelopes remain authoritative.
- The index stores stable source references and bounded metadata, not raw event payloads or full geometry.
- Address indexing uses a strict display-field allowlist. Owner mailing address and parcel identifiers are not copied.
- Public GIS remains public reference data; source labels are preserved, not upgraded.
- Integrity states are preserved, not independently verified by the memory adapter.
- Unassigned events remain unassigned. Only an explicit Lebanon region declaration is region-scoped.
- UTC event time is used only when supplied by the temporal bridge; monotonic clocks remain monotonic and are not converted.
- Technical/research/decision/learning entries require source references and retain their review status.
- Lexical search is deterministic. No vector model or paid service is required.
- The index is rebuildable and explicitly non-authoritative. It cannot promote evidence or authorize operational decisions.

## API

```js
import {
  buildUniversalWorldMemoryIndex,
  searchUniversalWorldMemory,
} from './src/lib/universalWorldMemory.js';

const index = buildUniversalWorldMemoryIndex({
  worldSnapshot,
  temporalProjection,
  knowledgeRecords,
  indexedAt: '2026-12-28T12:00:00.000Z',
});

const results = searchUniversalWorldMemory(index, {
  query: 'hydrant address incident',
  domains: ['world', 'event', 'evidence'],
  regionId: 'lebanon-mo-us',
  limit: 20,
});
```

## Verification

```bash
npm run test:universal-memory
```

The regression suite checks deterministic rebuilds, source references, evidence-class preservation, region scoping, non-UTC clock handling, no evidence promotion, and exclusion of disallowed owner-mailing fields.

## Not implemented / not claimed

- Persistent encrypted memory storage or key management.
- Authenticated Core event retrieval or durable acceptance receipts.
- Full-text semantic/vector retrieval.
- Agent runtime writes or autonomous memory admission.
- Building identity reconciliation across conflicting external sources.
- Physical accuracy, building completeness, occupancy, hazard truth or operational qualification.

These require separate source, authorization, security and validation gates. This V1 is a local, deterministic integration adapter, not a deployed universal memory service.

## Specialist-agent retrieval adapter

The companion module `src/lib/universalMemoryAgentAdapter.js` provides task-scoped, read-only context from the same index. It requires a stable task ID and a query (or task title/objective), returns source references and trust labels, and explicitly denies memory writes, evidence promotion and operational authority. It does not authenticate workers or execute agents; those controls remain with the owned agent runtime and its signed task/review protocol.

Run `npm run test:universal-memory-agent` for the adapter regression checks.
