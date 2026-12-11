import {createHash} from 'node:crypto';
export function enqueueDiscovery(ledger,candidates){
 const valid=candidates.filter(c=>typeof c.id==='string'&&c.id.trim()&&c.authorized===true&&c.cost===0&&typeof c.source==='string'&&c.source.startsWith('https://')&&typeof c.hypothesis==='string'&&c.hypothesis.trim()&&typeof c.falsifier==='string'&&c.falsifier.trim()&&[c.value,c.feasibility,c.evidence].every(n=>Number.isFinite(n)&&n>=0&&n<=5));
 valid.sort((a,b)=>(2*b.value+b.feasibility+b.evidence)-(2*a.value+a.feasibility+a.evidence)||a.id.localeCompare(b.id));
 return valid.map(c=>{const key=createHash('sha256').update(JSON.stringify([c.id,c.source,c.hypothesis,c.falsifier])).digest('hex');let dependencies=[];const ids=[];for(const stage of ['source-review','experiment-plan','synthetic-test','independent-review-request','commercial-assessment']){const id=ledger.add({key:key+':'+stage,department:stage,dependencies});ids.push(id);dependencies=[id];}return ids;});
}
