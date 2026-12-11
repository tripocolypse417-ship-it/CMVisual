import {createHash} from 'node:crypto';
// Internal fixture execution only. No network, external effects or independent validation claims.
export function runDiscoveryStep(ledger,now,handlers){
 const job=ledger.claim(now);
 if(!job)return {status:'idle'};
 if(!['source-review','experiment-plan','synthetic-test'].includes(job.department))return {status:'review-required',id:job.id};
 const handler=Object.hasOwn(handlers,job.department)?handlers[job.department]:null;
 if(typeof handler!=='function')return {status:'handler-missing',id:job.id};
 try{const result=handler(Object.freeze({...job}));if(!result||result.kind!=='synthetic'||result.passed!==true)return {status:'not-verified',id:job.id};const digest=createHash('sha256').update(JSON.stringify(result)).digest('hex');return {status:ledger.finish(job.id,job.token,now,'synthetic:'+digest)?'fixture-complete':'lease-rejected',id:job.id};}catch{return {status:'handler-failed',id:job.id};}
}
