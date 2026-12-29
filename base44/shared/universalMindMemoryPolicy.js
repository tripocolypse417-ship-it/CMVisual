export const MEMORY_TYPES = Object.freeze(['FACT', 'DECISION', 'PREFERENCE', 'PROCEDURE', 'PROJECT_CONTEXT']);
export const CLASSIFICATIONS = Object.freeze(['PUBLIC', 'INTERNAL', 'CONFIDENTIAL', 'RESTRICTED']);
export const MAX_TITLE_LENGTH = 160;
export const MAX_CONTENT_LENGTH = 12000;
export const MAX_TAGS = 12;
export const MAX_TAG_LENGTH = 40;
export const MAX_SOURCE_REF_LENGTH = 500;
export const MAX_PROVENANCE_LENGTH = 4000;

export function validateMemoryInput(input, { partial = false } = {}) {
  const errors = [];
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: ['INPUT_MUST_BE_OBJECT'] };
  const requireField = (key) => !partial || Object.prototype.hasOwnProperty.call(input, key);
  if (requireField('title') && (typeof input.title !== 'string' || !input.title.trim() || input.title.length > MAX_TITLE_LENGTH)) errors.push('TITLE_INVALID');
  if (requireField('content') && (typeof input.content !== 'string' || !input.content.trim() || input.content.length > MAX_CONTENT_LENGTH)) errors.push('CONTENT_INVALID');
  if (requireField('memory_type') && !MEMORY_TYPES.includes(input.memory_type)) errors.push('MEMORY_TYPE_INVALID');
  if (requireField('classification') && !CLASSIFICATIONS.includes(input.classification)) errors.push('CLASSIFICATION_INVALID');
  if (Object.hasOwn(input, 'tags') && (!Array.isArray(input.tags) || input.tags.length > MAX_TAGS || input.tags.some((tag) => typeof tag !== 'string' || !tag.trim() || tag.length > MAX_TAG_LENGTH))) errors.push('TAGS_INVALID');
  if (Object.hasOwn(input, 'source_agent') && (typeof input.source_agent !== 'string' || input.source_agent.length > 80)) errors.push('SOURCE_AGENT_INVALID');
  if (Object.hasOwn(input, 'source_ref') && (typeof input.source_ref !== 'string' || input.source_ref.length > MAX_SOURCE_REF_LENGTH)) errors.push('SOURCE_REF_INVALID');
  if (Object.hasOwn(input, 'provenance') && (!input.provenance || typeof input.provenance !== 'object' || Array.isArray(input.provenance))) errors.push('PROVENANCE_INVALID');
  let provenanceJson = '{}';
  if (Object.hasOwn(input, 'provenance')) {
    try {
      provenanceJson = JSON.stringify(input.provenance);
      if (provenanceJson.length > MAX_PROVENANCE_LENGTH) errors.push('PROVENANCE_TOO_LARGE');
    } catch { errors.push('PROVENANCE_INVALID'); }
  }
  return {
    ok: errors.length === 0,
    errors,
    value: errors.length ? null : {
      ...(requireField('title') ? { title: input.title.trim() } : {}),
      ...(requireField('content') ? { content: input.content.trim() } : {}),
      ...(requireField('memory_type') ? { memory_type: input.memory_type } : {}),
      ...(requireField('classification') ? { classification: input.classification } : {}),
      ...(Object.hasOwn(input, 'tags') ? { tags: [...new Set(input.tags.map((tag) => tag.trim()))] } : {}),
      ...(Object.hasOwn(input, 'source_agent') ? { source_agent: input.source_agent.trim() } : {}),
      ...(Object.hasOwn(input, 'source_ref') ? { source_ref: input.source_ref.trim() } : {}),
      ...(Object.hasOwn(input, 'provenance') ? { provenance_json: provenanceJson } : {}),
    },
  };
}

export function normalizeMemoryStatus(value) {
  return value === 'ARCHIVED' ? 'ARCHIVED' : 'ACTIVE';
}
