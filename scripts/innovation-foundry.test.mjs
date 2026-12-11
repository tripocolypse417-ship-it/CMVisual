import {test} from 'node:test';import assert from 'node:assert/strict';
export function rank(candidates){return candidates.filter(c=>c.authorized===true&&c.cost===0&&typeof c.source==='string'&&c.source.startsWith('https://')&&typeof c.hypothesis==='string'&&c.hypothesis.trim()&&typeof c.falsifier==='string'&&c.falsifier.trim()&&[c.value,c.feasibility,c.evidence].every(n=>Number.isFinite(n)&&n>=0&&n<=5)).map(c=>({...c,priority:2*c.value+c.feasibility+c.evidence})).sort((a,b)=>b.priority-a.priority||a.id.localeCompare(b.id));}
const base={id:'a',authorized:true,cost:0,source:'https://doi.org/10.6028/NIST.IR.8620',hypothesis:'Synthetic fusion improves baseline error',falsifier:'Holdout error fails to improve',value:4,feasibility:4,evidence:2};
test('rank bounded candidates',()=>assert.equal(rank([base,{...base,id:'b',value:5}])[0].id,'b'));
test('exclude missing falsifier, cost and unauthorized work',()=>assert.equal(rank([{...base,falsifier:''},{...base,cost:1},{...base,authorized:false}]).length,0));
test('reject invalid scoring',()=>assert.equal(rank([{...base,evidence:Infinity}]).length,0));
