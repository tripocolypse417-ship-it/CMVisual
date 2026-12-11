import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
// Single-writer research prototype. No external effects. Caller supplies trusted clock.
export class Ledger {
 constructor(path){this.path=path;this.jobs=fs.existsSync(path)?JSON.parse(fs.readFileSync(path,'utf8')):[];}
 save(){const tmp=this.path+'.'+randomUUID();fs.writeFileSync(tmp,JSON.stringify(this.jobs),{mode:0o600,flag:'wx'});fs.renameSync(tmp,this.path);}
 add({key,department,dependencies=[]}){if(typeof key!=='string'||!key||typeof department!=='string'||!department||!Array.isArray(dependencies)||dependencies.some(x=>typeof x!=='string'))throw Error('invalid job');const old=this.jobs.find(j=>j.key===key);if(old)return old.id;const id=randomUUID();this.jobs.push({id,key,department,dependencies,state:'ready',attempts:0});this.save();return id;}
 claim(now,ttl=60000){if(!Number.isSafeInteger(now)||!Number.isSafeInteger(ttl)||ttl<=0||ttl>3600000)throw Error('invalid clock');for(const j of this.jobs){if(j.state==='running'&&j.until<=now){j.state=j.attempts>=3?'failed':'ready';delete j.token;}}const j=this.jobs.find(j=>j.state==='ready'&&j.dependencies.every(id=>this.jobs.some(d=>d.id===id&&d.state==='verified')));if(!j){this.save();return null;}Object.assign(j,{state:'running',token:randomUUID(),until:now+ttl,attempts:j.attempts+1});this.save();return structuredClone(j);}
 finish(id,token,now,evidence){const j=this.jobs.find(x=>x.id===id);if(!j||j.state!=='running'||j.token!==token||!Number.isSafeInteger(now)||now>=j.until||typeof evidence!=='string'||!evidence.trim())return false;Object.assign(j,{state:'verified',evidence});delete j.token;this.save();return true;}
}
