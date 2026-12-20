// Tamper-evident research ledger, not authenticated storage or a legal chain of custody.
const encode=new TextEncoder();
function canonical(v){
 if(v===null||typeof v==='boolean'||typeof v==='string'||(typeof v==='number'&&Number.isFinite(v)))return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 if(v&&Object.getPrototypeOf(v)===Object.prototype)return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
 throw new Error('Unsupported evidence value');
}
async function digest(v){return Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',encode.encode(canonical(v)))),b=>b.toString(16).padStart(2,'0')).join('');}
export async function sealEvidence(records){
 const entries=[],seen=new Set();let previous='GENESIS';
 for(const record of records){
 if(record?.authorized!==true||typeof record.evidenceId!=='string'||!record.evidenceId||seen.has(record.evidenceId))throw new Error('Invalid or duplicate evidence');
 seen.add(record.evidenceId);
 const payload=JSON.parse(canonical(record)),index=entries.length;
 const hash=await digest({index,previous,payload});entries.push({index,previous,payload,hash});previous=hash;
 }
 return {entries,head:previous,researchOnly:true};
}
export async function verifyEvidence(ledger,expectedHead){
 if(typeof expectedHead!=='string'||!Array.isArray(ledger?.entries))return false;
 try{const rebuilt=await sealEvidence(ledger.entries.map(e=>e.payload));return rebuilt.head===expectedHead&&ledger.head===expectedHead&&canonical(rebuilt.entries)===canonical(ledger.entries);}catch{return false;}
}
