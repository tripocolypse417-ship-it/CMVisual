#!/usr/bin/env node
// Read-only comparison of ordered isolated field-test JSON exports.
// SHA-256 equality is not authenticity, physical accuracy, or server acceptance.
// JSON.stringify order must match the original exporter. Retain original files unchanged.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const digest = value => createHash('sha256').update(value, 'utf8').digest('hex');
function auditExports(bundles, digest) {
  if (!Array.isArray(bundles) || bundles.length < 2) throw new Error('At least two chronological exports required');
  const issues = [], stages = [];
  let previous = new Map(), previousTime = -Infinity;
  const hex = /^[a-f0-9]{64}$/;
  for (let i = 0; i < bundles.length; i++) {
    const b = bundles[i], current = new Map();
    const fail = (reason, id = null) => issues.push({stage:i+1,reason,id});
    if (!b || b.kind !== 'WAVERADAR_ISOLATED_RESEARCH_EXPORT' || !Array.isArray(b.records)) {
      fail('INVALID_EXPORT'); stages.push({stage:i+1,records:null}); continue;
    }
    const time = Date.parse(b.exportedAt);
    if (!Number.isFinite(time) || time < previousTime) fail('EXPORT_TIME_INVALID_OR_REVERSED');
    if (Number.isFinite(time)) previousTime = time;
    let manual = 0, native = 0;
    for (const row of b.records) {
      const o = row?.original, id = row?.id;
      if (!o || typeof id !== 'string' || !id || id !== o.id) { fail('INVALID_RECORD_ID',typeof id==='string'?id:null); continue; }
      if (current.has(id)) { fail('DUPLICATE_ID',id); continue; }
      if (o.incidentId !== 'isolated-field-test' || o.validationState !== 'NOT_INDEPENDENTLY_VALIDATED' || o.integrityState !== 'UNASSESSED' || o.spatialPoseState !== 'UNAVAILABLE' || o.sourceClockDomain !== 'DEVICE_RECEIPT_UTC') fail('INVALID_EVIDENCE_BOUNDARY',id);
      if (!Number.isFinite(Date.parse(o.capturedAt))) fail('INVALID_CAPTURE_TIME',id);
      if (o.kind === 'MANUAL_ANNOTATION' && o.evidenceClass === 'UNKNOWN' && typeof o.payload?.note === 'string' && o.payload.note.trim()) manual++;
      else if (o.kind === 'NATIVE_SENSOR_SNAPSHOT' && o.evidenceClass === 'MEASURED' && o.payload?.measurements && Object.values(o.payload.measurements).some(v=>Array.isArray(v?.values)&&v.values.length&&v.values.every(Number.isFinite))) native++;
      else fail('UNSUPPORTED_OR_INVALID_RECORD',id);
      const computed = digest(JSON.stringify(o));
      if (typeof row.sha256 !== 'string' || !hex.test(row.sha256) || row.sha256 !== computed) fail('CHECKSUM_MISMATCH',id);
      current.set(id, computed);
    }
    if (!current.size) fail('EMPTY_JOURNAL');
    for (const [id, hash] of previous) {
      if (!current.has(id)) fail('ORIGINAL_MISSING',id);
      else if (current.get(id) !== hash) fail('ORIGINAL_CHANGED',id);
    }
    stages.push({stage:i+1,records:b.records.length,unique:current.size,manual,native});
    previous = current;
  }
  return {result:issues.length?'CONTINUITY_CHECK_FAILED':'LOCAL_CONTENT_CONTINUITY_ONLY', independentValidation:false, serverReceiptVerified:false, stages,issues};
}
function selfTest(audit,digest) {
 const assert=(ok,name)=>{if(!ok)throw new Error(name);};
 const record=(id,note='test')=>{const original={id,incidentId:'isolated-field-test',kind:'MANUAL_ANNOTATION',capturedAt:'2026-12-07T00:00:00Z',sourceClockDomain:'DEVICE_RECEIPT_UTC',evidenceClass:'UNKNOWN',integrityState:'UNASSESSED',validationState:'NOT_INDEPENDENTLY_VALIDATED',spatialPoseState:'UNAVAILABLE',payload:{note}};return {id,original,sha256:digest(JSON.stringify(original))};};
 const bundle=(records,exportedAt='2026-12-07T00:01:00Z')=>({kind:'WAVERADAR_ISOLATED_RESEARCH_EXPORT',exportedAt,records});
 const a=record('a'),b=record('b'),base=bundle([a]), good=bundle([a,b]);
 const cases=[
 ['append passes',[base,good],null],
 ['missing original',[base,bundle([b])],'ORIGINAL_MISSING'],
 ['rehashed alteration',[base,bundle([record('a','changed')])],'ORIGINAL_CHANGED'],
 ['checksum tamper',[base,bundle([{...a,sha256:'0'.repeat(64)}])],'CHECKSUM_MISMATCH'],
 ['duplicate',[base,bundle([a,a])],'DUPLICATE_ID'],
 ['empty',[base,bundle([])],'EMPTY_JOURNAL'],
 ['invalid envelope',[base,{}],'INVALID_EXPORT'],
 ['reversed time',[base,bundle([a],'2026-12-06T00:00:00Z')],'EXPORT_TIME_INVALID_OR_REVERSED'],
 ['false validation',[base,bundle([{...a,original:{...a.original,validationState:'VERIFIED'}}])],'INVALID_EVIDENCE_BOUNDARY'],
 ['mismatched id',[base,bundle([{...a,id:'b'}])],'INVALID_RECORD_ID'],
 ['unsupported kind',[base,bundle([{...a,original:{...a.original,kind:'UNKNOWN'}}])],'UNSUPPORTED_OR_INVALID_RECORD']
 ];
 for(const [name,inputs,reason] of cases){const r=audit(inputs,digest);assert(reason?r.issues.some(v=>v.reason===reason):r.result==='LOCAL_CONTENT_CONTINUITY_ONLY',name);assert(r.independentValidation===false&&r.serverReceiptVerified===false,name+' promotion');}
 return cases.length;
}
try {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--self-test') {
    console.log(JSON.stringify({syntheticChecks: selfTest(auditExports, digest), result:'PASS'}));
  } else {
    const bundles = args.map(path => JSON.parse(readFileSync(path, 'utf8')));
    const report = auditExports(bundles, digest);
    console.log(JSON.stringify(report, null, 2));
    if (report.issues.length) process.exitCode = 1;
  }
} catch (error) {
  console.error(JSON.stringify({result:'AUDIT_UNAVAILABLE', reason:'Invalid input or unreadable export'}));
  process.exitCode = 2;
}
