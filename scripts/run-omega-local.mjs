import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync,renameSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const tasks=['benchmark-fusion-foundry','research-correlation-fusion','research-active-evidence','research-fusion-tournament','research-cooperative-recovery','research-pilot-alignment','research-shared-bias-reference','research-evidence-lineage','research-spatial-observability','test-research-evidence-planner'];
const dir=resolve('omega-local-results');mkdirSync(dir,{recursive:true});
const results=[];
for(const task of tasks){
 const r=spawnSync(process.execPath,['scripts/'+task+'.mjs'],{encoding:'utf8',timeout:30000,maxBuffer:2*1024*1024});
 let valid=false;try{valid=JSON.parse(r.stdout).evidenceClass==='SIMULATED'}catch{}
 const passed=r.status===0&&valid;
 if(passed){const path=resolve(dir,task+'.json');writeFileSync(path+'.tmp',r.stdout);renameSync(path+'.tmp',path)}
 results.push({task,passed,sha256:passed?createHash('sha256').update(r.stdout).digest('hex'):null});
}
const report={evidenceClass:'SIMULATED',independentlyValidated:false,results};
writeFileSync(resolve(dir,'manifest.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));if(results.some(r=>!r.passed))process.exitCode=1;
