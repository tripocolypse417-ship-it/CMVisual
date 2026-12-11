import {createHash} from 'node:crypto';
// Trusted local handlers only. No external actions or production integrations.
export function runEnterpriseStep(ledger,now,handlers){
 const job=ledger.claim(now);if(!job)return {status:'idle'};
 if(!/^(funding|sales|correspondence|procurement|manufacturing|logistics|training|intellectualProperty|engineering|support|finance):[a-z-]+$/.test(job.department))return {status:'unsupported',id:job.id};
 const handler=Object.hasOwn(handlers,job.department)?handlers[job.department]:null;
 if(typeof handler!=='function')return {status:'handler-missing',id:job.id};
 try{const result=handler(Object.freeze(structuredClone(job)));if(result?.kind!=='synthetic'||result.passed!==true)return {status:'unverified',id:job.id};const digest=createHash('sha256').update(JSON.stringify(result)).digest('hex');return {status:ledger.finish(job.id,job.token,now,'synthetic:'+digest)?'fixture-complete':'lease-rejected',id:job.id};}catch{return {status:'handler-failed',id:job.id};}
}
