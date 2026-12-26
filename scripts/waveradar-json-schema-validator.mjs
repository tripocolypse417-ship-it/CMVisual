const SUPPORTED = new Set(['$schema','title','description','type','const','enum','required','additionalProperties','properties','items','format','minLength','minimum','pattern','uniqueItems']);

function isObject(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function isRfc3339(value) {
  if (typeof value !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|([+-])(\d{2}):(\d{2}))$/.exec(value);
  if (!m) return false;
  const [, ys, mos, ds, hs, mis, ss, zone, , oh, om] = m;
  const [y, mo, d, h, mi, s] = [ys, mos, ds, hs, mis, ss].map(Number);
  if (mo < 1 || mo > 12 || h > 23 || mi > 59 || s > 59 || (zone !== 'Z' && (Number(oh) > 23 || Number(om) > 59))) return false;
  const date = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d && Number.isFinite(Date.parse(value));
}
function matchesType(value, type) {
  switch (type) {
    case 'object': return isObject(value);
    case 'array': return Array.isArray(value);
    case 'string': return typeof value === 'string';
    case 'number': return typeof value === 'number' && Number.isFinite(value);
    case 'integer': return Number.isSafeInteger(value);
    case 'boolean': return typeof value === 'boolean';
    case 'null': return value === null;
    default: throw new Error('UNSUPPORTED_SCHEMA_TYPE:' + type);
  }
}
const stable = value => Array.isArray(value) ? value.map(stable) : isObject(value) ? Object.fromEntries(Object.keys(value).sort().map(k => [k, stable(value[k])])) : value;

function assertSupportedSchema(schema, path = '$schema') {
  if (!isObject(schema)) throw new Error('SCHEMA_NODE_NOT_OBJECT:' + path);
  for (const keyword of Object.keys(schema)) if (!SUPPORTED.has(keyword)) throw new Error('UNSUPPORTED_SCHEMA_KEYWORD:' + path + '.' + keyword);
  const types = schema.type === undefined ? [] : Array.isArray(schema.type) ? schema.type : [schema.type];
  for (const type of types) if (!['object','array','string','number','integer','boolean','null'].includes(type)) throw new Error('UNSUPPORTED_SCHEMA_TYPE:' + path + ':' + type);
  if (schema.format && !['uuid','date-time'].includes(schema.format)) throw new Error('UNSUPPORTED_SCHEMA_FORMAT:' + path + ':' + schema.format);
  if (schema.additionalProperties !== undefined && typeof schema.additionalProperties !== 'boolean') throw new Error('UNSUPPORTED_ADDITIONAL_PROPERTIES_SCHEMA:' + path);
  if (schema.properties !== undefined && !isObject(schema.properties)) throw new Error('SCHEMA_PROPERTIES_INVALID:' + path);
  if (schema.items !== undefined) assertSupportedSchema(schema.items, path + '.items');
  for (const [key, child] of Object.entries(schema.properties ?? {})) assertSupportedSchema(child, path + '.properties.' + key);
  if (schema.pattern !== undefined) { try { new RegExp(schema.pattern); } catch { throw new Error('SCHEMA_PATTERN_INVALID:' + path); } }
  if (schema.required !== undefined && (!Array.isArray(schema.required) || schema.required.some(x => typeof x !== 'string'))) throw new Error('SCHEMA_REQUIRED_INVALID:' + path);
  if (schema.enum !== undefined && !Array.isArray(schema.enum)) throw new Error('SCHEMA_ENUM_INVALID:' + path);
}

/** Fail-closed validator for the JSON Schema keywords used by WaveRadar's v1 envelope. */
function validateNode(value, schema, path = '
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some(type => matchesType(value, type))) return [{ path, code: 'TYPE_MISMATCH', expected: types, actual: value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value }];
  }
  if (Object.hasOwn(schema, 'const') && JSON.stringify(stable(value)) !== JSON.stringify(stable(schema.const))) errors.push({ path, code: 'CONST_MISMATCH' });
  if (schema.enum && !schema.enum.some(item => JSON.stringify(stable(item)) === JSON.stringify(stable(value)))) errors.push({ path, code: 'ENUM_MISMATCH' });
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && [...value].length < schema.minLength) errors.push({ path, code: 'MIN_LENGTH' });
    if (schema.pattern && !(new RegExp(schema.pattern).test(value))) errors.push({ path, code: 'PATTERN_MISMATCH' });
    if (schema.format === 'uuid' && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) errors.push({ path, code: 'UUID_FORMAT' });
    if (schema.format === 'date-time' && !isRfc3339(value)) errors.push({ path, code: 'DATE_TIME_FORMAT' });
    if (schema.format && !['uuid','date-time'].includes(schema.format)) throw new Error('UNSUPPORTED_SCHEMA_FORMAT:' + schema.format);
  }
  if (typeof value === 'number' && schema.minimum !== undefined && value < schema.minimum) errors.push({ path, code: 'MINIMUM' });
  if (Array.isArray(value)) {
    if (schema.uniqueItems) {
      const values = value.map(item => JSON.stringify(stable(item)));
      if (new Set(values).size !== values.length) errors.push({ path, code: 'DUPLICATE_ITEMS' });
    }
    if (schema.items) value.forEach((item, index) => errors.push(...validateNode(item, schema.items, path + '[' + index + ']')));
  }
  if (isObject(value)) {
    for (const key of schema.required ?? []) if (!Object.hasOwn(value, key)) errors.push({ path: path + '.' + key, code: 'REQUIRED' });
    const properties = schema.properties ?? {};
    if (schema.additionalProperties === false) for (const key of Object.keys(value)) if (!Object.hasOwn(properties, key)) errors.push({ path: path + '.' + key, code: 'ADDITIONAL_PROPERTY' });
    for (const [key, childSchema] of Object.entries(properties)) if (Object.hasOwn(value, key)) errors.push(...validateNode(value[key], childSchema, path + '.' + key));
  }
  return errors;
}
) {
  const errors = [];
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some(type => matchesType(value, type))) return [{ path, code: 'TYPE_MISMATCH', expected: types, actual: value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value }];
  }
  if (Object.hasOwn(schema, 'const') && JSON.stringify(stable(value)) !== JSON.stringify(stable(schema.const))) errors.push({ path, code: 'CONST_MISMATCH' });
  if (schema.enum && !schema.enum.some(item => JSON.stringify(stable(item)) === JSON.stringify(stable(value)))) errors.push({ path, code: 'ENUM_MISMATCH' });
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && [...value].length < schema.minLength) errors.push({ path, code: 'MIN_LENGTH' });
    if (schema.pattern && !(new RegExp(schema.pattern).test(value))) errors.push({ path, code: 'PATTERN_MISMATCH' });
    if (schema.format === 'uuid' && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) errors.push({ path, code: 'UUID_FORMAT' });
    if (schema.format === 'date-time' && !isRfc3339(value)) errors.push({ path, code: 'DATE_TIME_FORMAT' });
    if (schema.format && !['uuid','date-time'].includes(schema.format)) throw new Error('UNSUPPORTED_SCHEMA_FORMAT:' + schema.format);
  }
  if (typeof value === 'number' && schema.minimum !== undefined && value < schema.minimum) errors.push({ path, code: 'MINIMUM' });
  if (Array.isArray(value)) {
    if (schema.uniqueItems) {
      const values = value.map(item => JSON.stringify(stable(item)));
      if (new Set(values).size !== values.length) errors.push({ path, code: 'DUPLICATE_ITEMS' });
    }
    if (schema.items) value.forEach((item, index) => errors.push(...validateJsonSchema(item, schema.items, path + '[' + index + ']')));
  }
  if (isObject(value)) {
    for (const key of schema.required ?? []) if (!Object.hasOwn(value, key)) errors.push({ path: path + '.' + key, code: 'REQUIRED' });
    const properties = schema.properties ?? {};
    if (schema.additionalProperties === false) for (const key of Object.keys(value)) if (!Object.hasOwn(properties, key)) errors.push({ path: path + '.' + key, code: 'ADDITIONAL_PROPERTY' });
    for (const [key, childSchema] of Object.entries(properties)) if (Object.hasOwn(value, key)) errors.push(...validateJsonSchema(value[key], childSchema, path + '.' + key));
  }
  return errors;
}

export function validateJsonSchema(value, schema, path = '$') {
  assertSupportedSchema(schema);
  return validateNode(value, schema, path);
}
) {
  const errors = [];
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some(type => matchesType(value, type))) return [{ path, code: 'TYPE_MISMATCH', expected: types, actual: value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value }];
  }
  if (Object.hasOwn(schema, 'const') && JSON.stringify(stable(value)) !== JSON.stringify(stable(schema.const))) errors.push({ path, code: 'CONST_MISMATCH' });
  if (schema.enum && !schema.enum.some(item => JSON.stringify(stable(item)) === JSON.stringify(stable(value)))) errors.push({ path, code: 'ENUM_MISMATCH' });
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && [...value].length < schema.minLength) errors.push({ path, code: 'MIN_LENGTH' });
    if (schema.pattern && !(new RegExp(schema.pattern).test(value))) errors.push({ path, code: 'PATTERN_MISMATCH' });
    if (schema.format === 'uuid' && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) errors.push({ path, code: 'UUID_FORMAT' });
    if (schema.format === 'date-time' && !isRfc3339(value)) errors.push({ path, code: 'DATE_TIME_FORMAT' });
    if (schema.format && !['uuid','date-time'].includes(schema.format)) throw new Error('UNSUPPORTED_SCHEMA_FORMAT:' + schema.format);
  }
  if (typeof value === 'number' && schema.minimum !== undefined && value < schema.minimum) errors.push({ path, code: 'MINIMUM' });
  if (Array.isArray(value)) {
    if (schema.uniqueItems) {
      const values = value.map(item => JSON.stringify(stable(item)));
      if (new Set(values).size !== values.length) errors.push({ path, code: 'DUPLICATE_ITEMS' });
    }
    if (schema.items) value.forEach((item, index) => errors.push(...validateNode(item, schema.items, path + '[' + index + ']')));
  }
  if (isObject(value)) {
    for (const key of schema.required ?? []) if (!Object.hasOwn(value, key)) errors.push({ path: path + '.' + key, code: 'REQUIRED' });
    const properties = schema.properties ?? {};
    if (schema.additionalProperties === false) for (const key of Object.keys(value)) if (!Object.hasOwn(properties, key)) errors.push({ path: path + '.' + key, code: 'ADDITIONAL_PROPERTY' });
    for (const [key, childSchema] of Object.entries(properties)) if (Object.hasOwn(value, key)) errors.push(...validateNode(value[key], childSchema, path + '.' + key));
  }
  return errors;
}
) {
  const errors = [];
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some(type => matchesType(value, type))) return [{ path, code: 'TYPE_MISMATCH', expected: types, actual: value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value }];
  }
  if (Object.hasOwn(schema, 'const') && JSON.stringify(stable(value)) !== JSON.stringify(stable(schema.const))) errors.push({ path, code: 'CONST_MISMATCH' });
  if (schema.enum && !schema.enum.some(item => JSON.stringify(stable(item)) === JSON.stringify(stable(value)))) errors.push({ path, code: 'ENUM_MISMATCH' });
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && [...value].length < schema.minLength) errors.push({ path, code: 'MIN_LENGTH' });
    if (schema.pattern && !(new RegExp(schema.pattern).test(value))) errors.push({ path, code: 'PATTERN_MISMATCH' });
    if (schema.format === 'uuid' && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) errors.push({ path, code: 'UUID_FORMAT' });
    if (schema.format === 'date-time' && !isRfc3339(value)) errors.push({ path, code: 'DATE_TIME_FORMAT' });
    if (schema.format && !['uuid','date-time'].includes(schema.format)) throw new Error('UNSUPPORTED_SCHEMA_FORMAT:' + schema.format);
  }
  if (typeof value === 'number' && schema.minimum !== undefined && value < schema.minimum) errors.push({ path, code: 'MINIMUM' });
  if (Array.isArray(value)) {
    if (schema.uniqueItems) {
      const values = value.map(item => JSON.stringify(stable(item)));
      if (new Set(values).size !== values.length) errors.push({ path, code: 'DUPLICATE_ITEMS' });
    }
    if (schema.items) value.forEach((item, index) => errors.push(...validateJsonSchema(item, schema.items, path + '[' + index + ']')));
  }
  if (isObject(value)) {
    for (const key of schema.required ?? []) if (!Object.hasOwn(value, key)) errors.push({ path: path + '.' + key, code: 'REQUIRED' });
    const properties = schema.properties ?? {};
    if (schema.additionalProperties === false) for (const key of Object.keys(value)) if (!Object.hasOwn(properties, key)) errors.push({ path: path + '.' + key, code: 'ADDITIONAL_PROPERTY' });
    for (const [key, childSchema] of Object.entries(properties)) if (Object.hasOwn(value, key)) errors.push(...validateJsonSchema(value[key], childSchema, path + '.' + key));
  }
  return errors;
}

export function validateJsonSchema(value, schema, path = '$') {
  assertSupportedSchema(schema);
  return validateNode(value, schema, path);
}
