/**
 * Rebuildable, read-only Universal Memory index for WaveRadar.
 *
 * This module indexes references from the Lebanon world snapshot and temporal
 * event projection. It is not an evidence ledger, source of truth, vector DB,
 * integrity verifier, or operational decision engine. Original records remain
 * authoritative and are never mutated.
 */
export const UNIVERSAL_MEMORY_VERSION = 'waveradar-universal-memory-v1';
export const MEMORY_DOMAINS = Object.freeze([
  'world', 'evidence', 'event', 'technical', 'research', 'decision', 'learning',
]);

const text = value => typeof value === 'string' && value.trim().length > 0;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function parseJson(value, fallback) {
  if (object(value)) return value;
  if (typeof value !== 'string') return fallback;
  try {
    const parsed = JSON.parse(value);
    return (object(parsed) || Array.isArray(parsed)) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function stableId(parts) {
  return parts.map(value => encodeURIComponent(String(value ?? ''))).join(':');
}

function safeLabel(properties = {}) {
  const keys = [
    'address', 'fulladdr', 'siteaddress', 'streetaddress', 'street',
    'name', 'fename', 'streetall', 'cad_location', 'annoid',
  ];
  for (const key of keys) {
    const value = properties[key] ?? properties[key.toUpperCase()];
    if (text(value)) return value.trim().slice(0, 240);
  }
  return null;
}

function makeRecord({ domain, id, title, summary, sourceRefs, evidenceClass, integrityState,
  regionId, eventTime = null, knowledgeTime, attributes = {} }) {
  return {
    memory_id: `wrmem:v1:${domain}:${stableId([id])}`,
    memory_version: UNIVERSAL_MEMORY_VERSION,
    domain,
    title: text(title) ? title.trim().slice(0, 240) : id,
    summary: text(summary) ? summary.trim().slice(0, 1200) : '',
    region_id: regionId ?? null,
    event_time: eventTime ?? null,
    knowledge_time: knowledgeTime,
    evidence_class: evidenceClass ?? 'UNKNOWN',
    integrity_state: integrityState ?? 'UNASSESSED',
    source_refs: Array.isArray(sourceRefs) ? sourceRefs : [],
    attributes,
  };
}

function snapshotParts(snapshot) {
  const geographic = parseJson(snapshot?.geographic_reference_json, snapshot?.geographic_reference ?? {});
  const manifest = parseJson(snapshot?.source_manifest_json, null);
  return {
    regionId: snapshot?.twin_region_id ?? geographic.region_id ?? null,
    snapshotId: snapshot?.twin_snapshot_id ?? geographic.snapshot_id ?? null,
    capturedAt: snapshot?.captured_at ?? geographic.captured_at ?? null,
    featureSets: Array.isArray(geographic.feature_sets) ? geographic.feature_sets : [],
    sourceManifest: Array.isArray(manifest) ? manifest
      : (Array.isArray(geographic.sources) ? geographic.sources : []),
  };
}

/**
 * Build a deterministic index. Pass indexedAt explicitly for reproducible
 * results. No source data is modified and no original evidence is copied.
 */
export function buildUniversalWorldMemoryIndex({
  worldSnapshot = null,
  temporalProjection = null,
  knowledgeRecords = [],
  indexedAt = new Date().toISOString(),
} = {}) {
  if (!text(indexedAt) || !Number.isFinite(Date.parse(indexedAt))) {
    throw new TypeError('INDEXED_AT_MUST_BE_ISO_DATE');
  }
  if (!Array.isArray(knowledgeRecords)) throw new TypeError('KNOWLEDGE_RECORDS_MUST_BE_ARRAY');

  const records = [];
  const rejected = [];
  const { regionId, snapshotId, capturedAt, featureSets, sourceManifest } = snapshotParts(worldSnapshot);

  for (const layer of featureSets) {
    const features = Array.isArray(layer?.features) ? layer.features : [];
    for (const feature of features) {
      const properties = object(feature?.properties) ? feature.properties : {};
      const source = object(properties._twin) ? properties._twin : {};
      const featureId = feature?.id ?? properties.OBJECTID ?? properties.FID ?? null;
      if (!text(source.sourceId) || featureId === null || featureId === undefined || String(featureId) === '') {
        rejected.push({ kind: 'WORLD_FEATURE', reason: 'STABLE_SOURCE_AND_FEATURE_ID_REQUIRED' });
        continue;
      }
      const id = stableId([regionId, source.sourceId, featureId]);
      const label = safeLabel(properties);
      records.push(makeRecord({
        domain: 'world',
        id,
        title: label || `${layer.layer_key || 'World feature'} ${featureId}`,
        summary: `Geographic reference feature in layer ${layer.layer_key || 'unknown'}.`,
        sourceRefs: [{
          kind: 'WORLD_SNAPSHOT_FEATURE',
          region_id: regionId,
          snapshot_id: snapshotId,
          layer_key: layer.layer_key ?? null,
          source_id: source.sourceId,
          feature_id: String(featureId),
        }],
        evidenceClass: source.evidenceClass || 'UNKNOWN',
        integrityState: 'UNASSESSED',
        regionId,
        eventTime: null,
        knowledgeTime: indexedAt,
        attributes: {
          layer_key: layer.layer_key ?? null,
          source_name: source.sourceName ?? null,
          source_url: source.sourceUrl ?? null,
          operationally_verified: false,
          source_last_edit_at: source.sourceLastEditAt ?? null,
          geometry_present: Boolean(feature?.geometry),
        },
      }));
    }
  }

  for (const source of sourceManifest) {
    if (!text(source?.source_id)) {
      rejected.push({ kind: 'SOURCE_MANIFEST', reason: 'SOURCE_ID_REQUIRED' });
      continue;
    }
    records.push(makeRecord({
      domain: 'evidence',
      id: stableId([regionId, source.source_id]),
      title: source.source_name || source.source_id,
      summary: 'Source manifest entry for public geographic reference data.',
      sourceRefs: [{
        kind: 'WORLD_SOURCE_MANIFEST',
        region_id: regionId,
        snapshot_id: snapshotId,
        source_id: source.source_id,
      }],
      evidenceClass: source.evidence_class || 'UNKNOWN',
      integrityState: 'UNASSESSED',
      regionId,
      eventTime: null,
      knowledgeTime: indexedAt,
      attributes: {
        source_url: source.source_url ?? null,
        method_version: source.method_version ?? null,
        retrieved_at: source.retrieved_at ?? null,
        source_last_edit_at: source.source_last_edit_at ?? null,
        layer_keys: Array.isArray(source.layer_keys) ? [...source.layer_keys] : [],
        operationally_verified: false,
      },
    }));
  }

  const projectedEvents = Array.isArray(temporalProjection?.events) ? temporalProjection.events : [];
  for (const event of projectedEvents) {
    if (!text(event?.event_id)) {
      rejected.push({ kind: 'TEMPORAL_EVENT', reason: 'EVENT_ID_REQUIRED' });
      continue;
    }
    const sourceRef = {
      kind: 'CANONICAL_EVENT_ENVELOPE',
      event_id: event.event_id,
      source_id: event.source_id ?? null,
    };
    const scope = event.region_scope ?? 'UNASSIGNED';
    const eventRegion = scope === 'LEBANON_DECLARED'
      ? (temporalProjection.region_id ?? regionId)
      : null;
    const eventTime = event.timeline_at ?? null;

    records.push(makeRecord({
      domain: 'event',
      id: event.event_id,
      title: `${event.event_type || 'Event'} · ${event.source_id || 'unknown source'}`,
      summary: `Temporal event projection; region scope: ${scope}; spatial status: ${event.spatial_status || 'UNAVAILABLE'}.`,
      sourceRefs: [sourceRef],
      evidenceClass: event.evidence_class || 'UNKNOWN',
      integrityState: event.integrity_state || 'UNASSESSED',
      regionId: eventRegion,
      eventTime,
      knowledgeTime: event.received_at ?? indexedAt,
      attributes: {
        region_scope: scope,
        observed_clock_domain: event.observed_clock_domain ?? 'UNKNOWN',
        observed_at: event.observed_at ?? null,
        observed_monotonic_ns: event.observed_monotonic_ns ?? null,
        received_at: event.received_at ?? null,
        spatial_status: event.spatial_status ?? 'UNAVAILABLE',
        spatial_frame_id: event.spatial_frame_id ?? null,
        parent_event_ids: Array.isArray(event.parent_event_ids) ? [...event.parent_event_ids] : [],
      },
    }));

    records.push(makeRecord({
      domain: 'evidence',
      id: `event:${event.event_id}`,
      title: `Evidence record · ${event.event_id}`,
      summary: 'Evidence metadata linked to a canonical event; source integrity labels are preserved, not independently verified.',
      sourceRefs: [sourceRef],
      evidenceClass: event.evidence_class || 'UNKNOWN',
      integrityState: event.integrity_state || 'UNASSESSED',
      regionId: eventRegion,
      eventTime,
      knowledgeTime: event.received_at ?? indexedAt,
      attributes: { evidence_labels_independently_verified: false },
    }));
  }

  for (const item of knowledgeRecords) {
    if (!object(item) || !MEMORY_DOMAINS.includes(item.domain)
      || ['world', 'evidence', 'event'].includes(item.domain)
      || !text(item.record_id) || !text(item.title)
      || !Array.isArray(item.source_refs) || item.source_refs.length === 0) {
      rejected.push({ kind: 'KNOWLEDGE_RECORD', reason: 'DOMAIN_ID_TITLE_AND_SOURCE_REFS_REQUIRED' });
      continue;
    }
    records.push(makeRecord({
      domain: item.domain,
      id: item.record_id,
      title: item.title,
      summary: item.summary || '',
      sourceRefs: item.source_refs.map(ref => object(ref) ? { ...ref } : null).filter(Boolean),
      evidenceClass: item.evidence_class || 'UNKNOWN',
      integrityState: item.integrity_state || 'UNASSESSED',
      regionId: item.region_id ?? regionId,
      eventTime: item.event_time ?? null,
      knowledgeTime: item.knowledge_time ?? indexedAt,
      attributes: {
        review_status: item.review_status || 'PROPOSED',
        content_ref: item.content_ref ?? null,
      },
    }));
  }

  records.sort((a, b) => a.memory_id.localeCompare(b.memory_id));
  const ids = new Set();
  const unique = [];
  for (const record of records) {
    if (ids.has(record.memory_id)) {
      rejected.push({ kind: 'MEMORY_RECORD', memory_id: record.memory_id, reason: 'DUPLICATE_MEMORY_ID' });
      continue;
    }
    ids.add(record.memory_id);
    unique.push(record);
  }

  const counts = Object.fromEntries(MEMORY_DOMAINS.map(domain => [
    domain, unique.filter(record => record.domain === domain).length,
  ]));

  return {
    schema_version: '1.0.0',
    memory_version: UNIVERSAL_MEMORY_VERSION,
    index_id: `wrmem-index:v1:${stableId([regionId, snapshotId, indexedAt])}`,
    region_id: regionId,
    world_snapshot_id: snapshotId,
    indexed_at: indexedAt,
    records: unique,
    counts,
    rejected,
    controls: {
      derived_index_only: true,
      authoritative_source: false,
      source_records_mutated: false,
      source_evidence_copied: false,
      evidence_promotions_performed: false,
      semantic_vector_search_enabled: false,
      operational_eligibility: false,
    },
    limitations: [
      'This is a rebuildable index of source references, not the authoritative evidence ledger.',
      'Public geographic reference data is not independently surveyed ground truth.',
      'Source integrity labels are preserved, not independently verified.',
      'Non-UTC observation clocks are retained but are not placed on the UTC event timeline.',
      'Lexical retrieval is deterministic; semantic/vector retrieval is not implemented.',
      'Technical, research, decision and learning records require explicit source references and review metadata.',
    ],
  };
}

function tokenize(value) {
  return String(value ?? '').toLowerCase().match(/[a-z0-9][a-z0-9._:-]*/g) || [];
}

/** Deterministic lexical retrieval; results always retain source references. */
export function searchUniversalWorldMemory(index, {
  query = '',
  domains = MEMORY_DOMAINS,
  regionId = null,
  evidenceClasses = null,
  limit = 20,
} = {}) {
  if (!object(index) || !Array.isArray(index.records)) {
    throw new TypeError('MEMORY_INDEX_INVALID');
  }
  const terms = [...new Set(tokenize(query))];
  const allowedDomains = new Set(Array.isArray(domains) ? domains : MEMORY_DOMAINS);
  const allowedEvidence = Array.isArray(evidenceClasses) ? new Set(evidenceClasses) : null;
  const max = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 100) : 20;
  const matches = [];

  for (const record of index.records) {
    if (!allowedDomains.has(record.domain)) continue;
    if (regionId && record.region_id !== regionId) continue;
    if (allowedEvidence && !allowedEvidence.has(record.evidence_class)) continue;
    const haystack = tokenize([
      record.title, record.summary, record.memory_id, record.domain,
      record.region_id, record.evidence_class, record.integrity_state,
      ...Object.values(record.attributes || {}).filter(value => typeof value === 'string'),
      ...(record.source_refs || []).flatMap(ref => Object.values(ref || {}).filter(value => typeof value === 'string')),
    ].join(' '));
    const tokenSet = new Set(haystack);
    const matchedTerms = terms.filter(term => [...tokenSet].some(token => token === term || token.startsWith(term)));
    if (terms.length && matchedTerms.length === 0) continue;
    matches.push({
      record,
      score: terms.length ? matchedTerms.length / terms.length : 0,
      matched_terms: matchedTerms,
    });
  }

  matches.sort((a, b) => b.score - a.score || a.record.memory_id.localeCompare(b.record.memory_id));
  return {
    query,
    result_count: Math.min(matches.length, max),
    total_matches: matches.length,
    results: matches.slice(0, max),
    retrieval: 'DETERMINISTIC_LEXICAL',
    operational_eligibility: false,
  };
}
