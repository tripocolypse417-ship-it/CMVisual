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
function auditRecoveryProtocol(bundles, runId, digest) {
  if (typeof runId !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(runId)) throw new Error('A unique run ID of 8–64 safe characters is required');
  if (!Array.isArray(bundles) || bundles.length !== 4) throw new Error('Exactly four ordered exports required');
  const report = auditExports(bundles, digest);
  const names = ['BASELINE','AFTER_FORCE_STOP','AFTER_REBOOT','AFTER_OFFLINE_RECAPTURE'];
  const markers = names.map(name => `WR_TEST:${runId}:${name}`);
  const problems = [];
  let previousIds = new Set(), previousTime = -Infinity;
  for (let i=0;i<4;i++) {
    const b = bundles[i];
    const rows = Array.isArray(b?.records) ? b.records : [];
    const timestamp = Date.parse(b?.exportedAt);
    const fail = reason => problems.push({stage:i+1,reason});
    if (!Number.isFinite(timestamp) || timestamp <= previousTime) fail('STAGE_TIME_NOT_STRICTLY_INCREASING');
    const matching = rows.filter(row=>row?.original?.kind==='MANUAL_ANNOTATION' && row.original.payload?.note===markers[i]);
    if (matching.length!==1) fail('EXPECTED_UNIQUE_STAGE_MARKER_MISSING_OR_DUPLICATED');
    else {
      const row=matching[0], t=Date.parse(row.original.capturedAt);
      if (previousIds.has(row.id)) fail('STAGE_MARKER_NOT_NEW');
      if (!Number.isFinite(t)||t<=previousTime||t>timestamp) fail('STAGE_MARKER_CAPTURE_TIME_OUTSIDE_INTERVAL');
    }
    for (let j=i+1;j<4;j++) if(rows.some(row=>row?.original?.payload?.note===markers[j])) fail('FUTURE_STAGE_MARKER_PRESENT');
    if(i===3&&!rows.some(row=>!previousIds.has(row?.id)&&row?.original?.kind==='NATIVE_SENSOR_SNAPSHOT'&&row.original.sampleStatus==='AT_LEAST_ONE_RECENT_SAMPLE'&&Object.values(row.original.payload?.measurements||{}).some(m=>Array.isArray(m?.values)&&m.values.length>0&&m.values.every(Number.isFinite)&&Number.isFinite(m.ageMs)&&m.ageMs>=0&&m.ageMs<=5000)&&Date.parse(row.original.capturedAt)>previousTime&&Date.parse(row.original.capturedAt)<=timestamp)) fail('NO_NEW_RECENT_NATIVE_SAMPLE_IN_FINAL_STAGE');
    previousIds = new Set(rows.map(row=>row?.id));
    previousTime = timestamp;
  }
  return {...report,result:report.issues.length||problems.length?'RECOVERY_PROTOCOL_CHECK_FAILED':'RECOVERY_EXPORT_PATTERN_MATCH_ONLY',protocolIssues:problems,physicalActionsVerified:false,offlineStateVerified:false};
}
function recoverySelfTest(digest) {
  const runId='fixture_01';
  const names=['BASELINE','AFTER_FORCE_STOP','AFTER_REBOOT','AFTER_OFFLINE_RECAPTURE'];
  const time=n=>new Date(Date.UTC(2026,11,7,0,0,n)).toISOString();
  const make=(id,kind,payload,capturedAt,sampleStatus)=>{const original={id,incidentId:'isolated-field-test',kind,sourceClockDomain:'DEVICE_RECEIPT_UTC',capturedAt,evidenceClass:kind==='MANUAL_ANNOTATION'?'UNKNOWN':'MEASURED',integrityState:'UNASSESSED',validationState:'NOT_INDEPENDENTLY_VALIDATED',spatialPoseState:'UNAVAILABLE',sampleStatus,payload};return {id,original,sha256:digest(JSON.stringify(original))};};
  const marker=(i,id='m'+i)=>make(id,'MANUAL_ANNOTATION',{note:`WR_TEST:${runId}:${names[i]}`},time(i*10+1),'HUMAN_ANNOTATION_UNVERIFIED');
  const native=make('sensor','NATIVE_SENSOR_SNAPSHOT',{measurements:{motion:{values:[1,2,3],ageMs:1}}},time(32),'AT_LEAST_ONE_RECENT_SAMPLE');
  const stages=names.map((_,i)=>({kind:'WAVERADAR_ISOLATED_RESEARCH_EXPORT',exportedAt:time(i*10+5),records:[...names.slice(0,i+1).map((_,j)=>marker(j)),...(i===3?[native]:[])]}));
  const copy=()=>JSON.parse(JSON.stringify(stages));
  const cases=[['valid staged pattern',copy(),null]];
  let s=copy();s[1]=s[0];cases.push(['repeated export',s,'STAGE_TIME_NOT_STRICTLY_INCREASING']);
  s=copy();s[3].records.pop();cases.push(['missing native recapture',s,'NO_NEW_RECENT_NATIVE_SAMPLE_IN_FINAL_STAGE']);
  s=copy();s[0].records.push(marker(1));cases.push(['future marker',s,'FUTURE_STAGE_MARKER_PRESENT']);
  s=copy();s[2].records.push(marker(2,'second-m2'));cases.push(['duplicate marker',s,'EXPECTED_UNIQUE_STAGE_MARKER_MISSING_OR_DUPLICATED']);
  s=copy();s[3].records[4]=make('sensor','NATIVE_SENSOR_SNAPSHOT',{measurements:{motion:{values:[1],ageMs:9000}}},time(32),'AT_LEAST_ONE_RECENT_SAMPLE');cases.push(['stale sample despite recent label',s,'NO_NEW_RECENT_NATIVE_SAMPLE_IN_FINAL_STAGE']);
  s=copy();s[3].records[3]=make('m3','MANUAL_ANNOTATION',{note:`WR_TEST:${runId}:${names[3]}`},time(2),'HUMAN_ANNOTATION_UNVERIFIED');cases.push(['backdated marker',s,'STAGE_MARKER_CAPTURE_TIME_OUTSIDE_INTERVAL']);
  for(const [name,input,expected] of cases){const r=auditRecoveryProtocol(input,runId,digest);if(expected?!r.protocolIssues.some(x=>x.reason===expected):r.result!=='RECOVERY_EXPORT_PATTERN_MATCH_ONLY')throw new Error(name);if(r.physicalActionsVerified||r.offlineStateVerified||r.independentValidation||r.serverReceiptVerified)throw new Error('Invalid promotion');}
  return cases.length;
}
try {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--self-test') {
    console.log(JSON.stringify({syntheticChecks: selfTest(auditExports, digest) + recoverySelfTest(digest), result:'PASS'}));
  } else {
    const protocol = args[0] === '--protocol';
    const paths = protocol ? args.slice(2) : args;
    const bundles = paths.map(path => JSON.parse(readFileSync(path, 'utf8')));
    const report = protocol ? auditRecoveryProtocol(bundles, args[1], digest) : auditExports(bundles, digest);
    console.log(JSON.stringify(report, null, 2));
    if (report.issues.length || report.protocolIssues?.length) process.exitCode = 1;
  }
} catch (error) {
  console.error(JSON.stringify({result:'AUDIT_UNAVAILABLE', reason:'Invalid input or unreadable export'}));
  process.exitCode = 2;
}
