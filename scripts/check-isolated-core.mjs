import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
const names=['qualify-omega-adaptive-v11.mjs','test-fusion-consensus.mjs','test-range-multilateration.mjs','test-evidence-class.mjs'];
const results=names.map(name=>{
 const file=new URL(name,import.meta.url);
 if(!existsSync(file))return {name,state:'MISSING'};
 const r=spawnSync(process.execPath,[file.pathname],{encoding:'utf8',timeout:120000,maxBuffer:16*1024*1024});
 return {name,state:r.status===0&&!r.error?'PASS':'HOLD',exitCode:r.status,error:r.error?.message??null,stdoutTail:(r.stdout??'').slice(-2000),stderrTail:(r.stderr??'').slice(-2000)};
});
const pass=results.every(r=>r.state==='PASS');
console.log(JSON.stringify({schema:'waveradar.isolated-core-check.v1',results,executionGate:pass?'PASS':'HOLD',operationalPromotion:false,independentlyValidated:false,limitation:'Process exit status does not establish scientific qualification; individual reports require review.'},null,2));
process.exitCode=pass?0:1;
