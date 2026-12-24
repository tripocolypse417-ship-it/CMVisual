import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
const required=['audit:data','test:array-boundaries','test:physical-validation-queue','test:physical-validation-evidence','test:native-sensor-lifecycle','test:evidence-class','test:wifi-rtt-evidence','test:fusion-consensus','test:range-multilateration','typecheck','lint','build'];
const results=[];
for(const name of required){
 if(!Object.hasOwn(pkg.scripts??{},name)){results.push({name,state:'MISSING'});continue;}
 const start=Date.now();
 const r=spawnSync(process.platform==='win32'?'npm.cmd':'npm',['run',name],{cwd:new URL('..',import.meta.url),encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
 results.push({name,state:r.status===0&&!r.error?'PASS':'FAIL',exitCode:r.status,signal:r.signal,error:r.error?.message??null,durationMs:Date.now()-start,stdoutTail:(r.stdout??'').slice(-4000),stderrTail:(r.stderr??'').slice(-4000)});
}
const passed=results.filter(r=>r.state==='PASS').length;
console.log(JSON.stringify({schema:'waveradar.repository-qualification.v1',passed,total:required.length,results,softwareGate:passed===required.length?'PASS':'HOLD',operationalPromotion:false,independentlyValidated:false},null,2));
process.exitCode=passed===required.length?0:1;
