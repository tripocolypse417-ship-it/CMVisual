import assert from 'node:assert/strict';
import {test} from 'node:test';
// Synthetic policy model only; no external effects or persistent storage.
function authorize(job, completed, budget=0) {
 if (!job.id || !job.key || completed.has(job.key)) return false;
 if (!Number.isSafeInteger(job.cost) || job.cost<0 || job.cost>budget) return false;
 return job.kind==='internal' && job.cost===0 && job.dependencies.every(x=>completed.has(x));
}
const base={id:'1',key:'k',cost:0,kind:'internal',dependencies:[]};
test('internal reversible work allowed',()=>assert.equal(authorize(base,new Set()),true));
test('duplicate effect denied',()=>assert.equal(authorize(base,new Set(['k'])),false));
test('unfunded expense denied',()=>assert.equal(authorize({...base,cost:1},new Set()),false));
test('external order denied',()=>assert.equal(authorize({...base,kind:'order'},new Set()),false));
test('dependency gate',()=>assert.equal(authorize({...base,dependencies:['prior']},new Set()),false));
test('invalid cost denied',()=>assert.equal(authorize({...base,cost:NaN},new Set()),false));
