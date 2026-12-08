import assert from 'node:assert/strict';
import { CAPABILITIES, getCapability, evaluateCapability } from '../src/lib/capabilityRegistry.js';

const ctx = {deviceId:'test-device',buildId:'test-build',nowMs:100000};
const report = {modality:'CAMERA',deviceId:ctx.deviceId,buildId:ctx.buildId,supported:true,authorized:true,permission:'GRANTED',health:'HEALTHY',sourceId:'camera-1',sampleCount:1,sampleId:'sample-1',sampleReceivedAtMs:99000};
let count=0;
function check(name, fn){fn();count++;console.log('PASS '+name);}
const run=(e,c=ctx)=>evaluateCapability('visual-detection',e,c);
const blocked=(r)=>{assert.equal(r.eligible,false);assert.equal(r.operational,false);assert.equal(r.validationStatus,'NOT_INDEPENDENTLY_VALIDATED');};
check('static declaration cannot be available',()=>{for(const c of Object.values(CAPABILITIES)){assert.notEqual(c.status,'AVAILABLE');blocked(evaluateCapability(c.id,c.evidence,ctx));}});
check('legacy string list cannot authorize detection',()=>{const r=run(['CAMERA']);blocked(r);assert.equal(r.sourceStates[0].state,'UNKNOWN');});
check('missing runtime context cannot authorize',()=>{const r=run([report],{});blocked(r);assert.equal(r.reason,'LIVE_CONTEXT_REQUIRED');});
check('unknown capability fails closed',()=>blocked(evaluateCapability('does-not-exist',[report],ctx)));
check('valid looking report is still unverified',()=>{const r=run([report]);blocked(r);assert.equal(r.runtimeStatus,'REPORTED_RECENT_UNVERIFIED');});
for(const [name,patch,expected] of [
 ['unsupported',{supported:false},'UNSUPPORTED'],
 ['permission denied',{permission:'DENIED'},'BLOCKED'],
 ['not authorized',{authorized:false},'BLOCKED'],
 ['provider failure',{health:'FAILED'},'FAILED'],
 ['missing sample',{sampleCount:0},'UNKNOWN'],
 ['missing sample identifier',{sampleId:''},'UNKNOWN'],
 ['missing source identifier',{sourceId:''},'UNKNOWN'],
 ['unknown permission',{permission:'UNKNOWN'},'UNKNOWN'],
 ['stale sample',{sampleReceivedAtMs:94999},'STALE_OR_CLOCK_INVALID'],
 ['future sample',{sampleReceivedAtMs:100001},'STALE_OR_CLOCK_INVALID'],
 ['wrong device',{deviceId:'other'},'UNKNOWN'],
 ['wrong build',{buildId:'other'},'UNKNOWN'],
 ['nonfinite timestamp',{sampleReceivedAtMs:NaN},'UNKNOWN'],
 ['fractional sample count',{sampleCount:0.5},'UNKNOWN']
]){
 check(name,()=>{const r=run([{...report,...patch}]);blocked(r);assert.equal(r.sourceStates[0].state,expected);});
}
check('duplicated conflicting reports cannot pass',()=>{const r=run([report,{...report,sampleId:'another'}]);blocked(r);assert.equal(r.sourceStates[0].state,'CONFLICT');});
check('caller supplied validation cannot promote',()=>blocked(run([{...report,validated:true,operational:true}],{...ctx,validated:true})));
check('all required modalities must be present',()=>{const c=getCapability('visual-tracking');assert.ok(c.evidence.length>1);const r=evaluateCapability(c.id,[report],ctx);blocked(r);assert.ok(r.missingEvidence.length>0);});
check('no evidence never indicates safe absence',()=>{const r=run([]);blocked(r);assert.equal(r.runtimeStatus,'INCOMPLETE_OR_BLOCKED');});
console.log('Completed '+count+' synthetic capability truth checks. No physical or independent validation inferred.');
